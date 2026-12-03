-- Supabase RLS Isolation Role Matrix Verification (TEST-PLAN.md Section 3.1)
-- Executes inside a rolled-back transaction against Postgres with auth.users fixtures.

BEGIN;

DO $$
DECLARE
  v_admin_id UUID := '0195a000-0000-7000-8000-000000000101';
  v_coadmin_id UUID := '0195a000-0000-7000-8000-000000000102';
  v_child_id UUID := '0195a000-0000-7000-8000-000000000103';
  v_viewer_id UUID := '0195a000-0000-7000-8000-000000000104';
  v_outsider_id UUID := '0195a000-0000-7000-8000-000000000105';
  v_ws_id UUID := '0195a000-0000-7000-8000-000000000201';
  v_wallet_a UUID := '0195a000-0000-7000-8000-000000000301';
  v_wallet_b UUID := '0195a000-0000-7000-8000-000000000302';
  v_count INTEGER;
  v_failed BOOLEAN;
BEGIN
  -- Seed auth users and Family workspace as superuser.
  INSERT INTO auth.users (id, email) VALUES
    (v_admin_id, 'admin@kirafin.test'),
    (v_coadmin_id, 'coadmin@kirafin.test'),
    (v_child_id, 'child@kirafin.test'),
    (v_viewer_id, 'viewer@kirafin.test'),
    (v_outsider_id, 'outsider@kirafin.test')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.workspaces (id, name, type, created_by)
  VALUES (v_ws_id, 'Family Test', 'family', v_admin_id);

  INSERT INTO public.workspace_members (id, workspace_id, user_id, role) VALUES
    ('0195a000-0000-7000-8000-000000000401', v_ws_id, v_admin_id, 'admin'),
    ('0195a000-0000-7000-8000-000000000402', v_ws_id, v_coadmin_id, 'co_admin'),
    ('0195a000-0000-7000-8000-000000000403', v_ws_id, v_child_id, 'child'),
    ('0195a000-0000-7000-8000-000000000404', v_ws_id, v_viewer_id, 'viewer');

  INSERT INTO public.wallets (id, workspace_id, name, type, opening_balance_minor, cached_balance_minor) VALUES
    (v_wallet_a, v_ws_id, 'Child Allowance', 'e_wallet', 200000, 200000),
    (v_wallet_b, v_ws_id, 'Household Bank', 'bank', 10000000, 10000000);

  INSERT INTO public.child_wallet_assignments (workspace_id, user_id, wallet_id, assigned_by)
  VALUES (v_ws_id, v_child_id, v_wallet_a, v_admin_id);

  INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by) VALUES
    ('0195a000-0000-7000-8000-000000000501', v_ws_id, v_wallet_a, 'expense', 15000, 15000, now(), v_child_id),
    ('0195a000-0000-7000-8000-000000000502', v_ws_id, v_wallet_b, 'expense', 250000, 250000, now(), v_admin_id);

  -- 1 & 2. Test child role isolation under authenticated role.
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_child_id::text, true);

  SELECT count(*) INTO v_count FROM public.wallets WHERE workspace_id = v_ws_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected child to see exactly 1 assigned wallet, saw %', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.transactions WHERE workspace_id = v_ws_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected child to see exactly 1 transaction on Wallet A, saw %', v_count;
  END IF;

  -- Child insert into Wallet A succeeds.
  INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by)
  VALUES ('0195a000-0000-7000-8000-000000000503', v_ws_id, v_wallet_a, 'expense', 5000, 5000, now(), v_child_id);

  -- Child insert into Wallet B must fail RLS.
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by)
    VALUES ('0195a000-0000-7000-8000-000000000504', v_ws_id, v_wallet_b, 'expense', 5000, 5000, now(), v_child_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected child insert into unassigned Wallet B to fail RLS';
  END IF;

  -- Child cannot create wallet groups or customize wallets (ADR-05 / ADR-12).
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.wallet_groups (id, workspace_id, name)
    VALUES ('0195a000-0000-7000-8000-000000000701', v_ws_id, 'Child Illegal Group');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected child insert into wallet_groups to fail RLS';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.wallets SET color_token = 'rose' WHERE id = v_wallet_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    -- Also verify row was untouched even if Postgres returned 0 affected rows.
    PERFORM 1 FROM public.wallets WHERE id = v_wallet_a AND color_token = 'rose';
    IF FOUND THEN
      RAISE EXCEPTION 'Expected child wallet customization update to fail RLS';
    END IF;
  END IF;

  -- 3. Viewer can read but cannot write.
  PERFORM set_config('request.jwt.claim.sub', v_viewer_id::text, true);
  SELECT count(*) INTO v_count FROM public.wallets WHERE workspace_id = v_ws_id;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Expected viewer to see 2 wallets, saw %', v_count;
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by)
    VALUES ('0195a000-0000-7000-8000-000000000505', v_ws_id, v_wallet_a, 'expense', 5000, 5000, now(), v_viewer_id);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected viewer insert to fail RLS';
  END IF;

  -- 4 & 5. co_admin cannot write workspace_invites; admin cannot select encrypted_api_key.
  PERFORM set_config('request.jwt.claim.sub', v_coadmin_id::text, true);
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.workspace_invites (id, workspace_id, invite_code, role, created_by, expires_at)
    VALUES ('0195a000-0000-7000-8000-000000000601', v_ws_id, 'KRF-TEST01', 'viewer', v_coadmin_id, now() + interval '1 day');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected co_admin invite creation to fail RLS';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  INSERT INTO public.wallet_groups (id, workspace_id, name, sort_order)
  VALUES ('0195a000-0000-7000-8000-000000000702', v_ws_id, 'Household Cards', 1);

  v_failed := FALSE;
  BEGIN
    EXECUTE 'SELECT encrypted_api_key FROM public.workspace_ai_configs LIMIT 1';
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected direct SELECT of encrypted_api_key to fail column privilege check';
  END IF;

  -- 6. Outsider sees 0 rows.
  PERFORM set_config('request.jwt.claim.sub', v_outsider_id::text, true);
  SELECT count(*) INTO v_count FROM public.workspaces;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected outsider to see 0 workspaces, saw %', v_count;
  END IF;
END $$;

ROLLBACK;
