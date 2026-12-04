-- Owner/member RLS isolation matrix (TEST-PLAN.md section 3.1).
-- Executes inside a rolled-back transaction against Postgres with auth fixtures.

BEGIN;

DO $$
DECLARE
  v_owner_id UUID := '0195a000-0000-7000-8000-000000003101';
  v_member_id UUID := '0195a000-0000-7000-8000-000000003102';
  v_outsider_id UUID := '0195a000-0000-7000-8000-000000003105';
  v_new_member_id UUID := '0195a000-0000-7000-8000-000000003106';
  v_ws_id UUID := '0195a000-0000-7000-8000-000000003201';
  v_wallet_a UUID := '0195a000-0000-7000-8000-000000003301';
  v_wallet_b UUID := '0195a000-0000-7000-8000-000000003302';
  v_count INTEGER;
  v_failed BOOLEAN;
BEGIN
  -- Seed auth users. The workspace insert trigger creates the owner membership.
  INSERT INTO auth.users (id, email) VALUES
    (v_owner_id, 'owner@kirafin.test'),
    (v_member_id, 'member@kirafin.test'),
    (v_outsider_id, 'outsider@kirafin.test'),
    (v_new_member_id, 'newmember@kirafin.test')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.workspaces (id, name, type, created_by)
  VALUES (v_ws_id, 'Shared Household', 'family', v_owner_id);

  INSERT INTO public.workspace_members (id, workspace_id, user_id, role)
  VALUES ('0195a000-0000-7000-8000-000000003402', v_ws_id, v_member_id, 'member');

  INSERT INTO public.wallets (id, workspace_id, name, type, opening_balance_minor, cached_balance_minor) VALUES
    (v_wallet_a, v_ws_id, 'Household Bank', 'bank', 10000000, 10000000),
    (v_wallet_b, v_ws_id, 'Daily Cash', 'cash', 500000, 500000);

  INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by)
  VALUES ('0195a000-0000-7000-8000-000000003501', v_ws_id, v_wallet_a, 'expense', 15000, 15000, now(), v_owner_id);

  INSERT INTO public.workspace_ai_configs (
    workspace_id, base_url, encrypted_api_key, encryption_iv, encryption_tag,
    api_key_last4, model_id, updated_by
  ) VALUES (
    v_ws_id, 'https://api.example.test', 'ciphertext', 'iv', 'tag',
    '1234', 'test-model', v_owner_id
  );

  -- 1. A member reads and writes ledger data.
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_member_id::text, true);

  SELECT count(*) INTO v_count FROM public.wallets WHERE workspace_id = v_ws_id;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'Expected member to see 2 wallets, saw %', v_count;
  END IF;

  INSERT INTO public.transactions (id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by)
  VALUES ('0195a000-0000-7000-8000-000000003502', v_ws_id, v_wallet_b, 'expense', 5000, 5000, now(), v_member_id);

  -- 2. A member cannot manage membership, invites, or workspace settings.
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.workspace_members (id, workspace_id, user_id, role)
    VALUES ('0195a000-0000-7000-8000-000000003403', v_ws_id, v_new_member_id, 'member');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected member insert into workspace_members to fail RLS';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.workspace_invites (id, workspace_id, invite_code, role, created_by, expires_at)
    VALUES ('0195a000-0000-7000-8000-000000003601', v_ws_id, 'KRF-MEMBER', 'member', v_member_id, now() + interval '1 day');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected member invite creation to fail RLS';
  END IF;

  UPDATE public.workspaces SET name = 'Renamed by member' WHERE id = v_ws_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected member workspace settings update to touch 0 rows, touched %', v_count;
  END IF;
  IF (SELECT name FROM public.workspaces WHERE id = v_ws_id) <> 'Shared Household' THEN
    RAISE EXCEPTION 'Member changed the workspace name despite RLS';
  END IF;

  -- 3. The owner manages membership and invites.
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);

  INSERT INTO public.workspace_members (id, workspace_id, user_id, role)
  VALUES ('0195a000-0000-7000-8000-000000003404', v_ws_id, v_new_member_id, 'member');

  INSERT INTO public.workspace_invites (id, workspace_id, invite_code, role, created_by, expires_at)
  VALUES ('0195a000-0000-7000-8000-000000003602', v_ws_id, 'KRF-OWNER1', 'member', v_owner_id, now() + interval '1 day');

  -- 4. The last owner cannot demote themselves.
  v_failed := FALSE;
  BEGIN
    UPDATE public.workspace_members SET role = 'member'
    WHERE workspace_id = v_ws_id AND user_id = v_owner_id;
  EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected last-owner demotion to fail';
  END IF;

  -- 5. No client role can read the encrypted API key column.
  v_failed := FALSE;
  BEGIN
    EXECUTE 'SELECT encrypted_api_key FROM public.workspace_ai_configs LIMIT 1';
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Expected direct SELECT of encrypted_api_key to fail column privilege check';
  END IF;

  -- 6. An outsider sees no wallet or transaction rows.
  PERFORM set_config('request.jwt.claim.sub', v_outsider_id::text, true);

  SELECT count(*) INTO v_count FROM public.wallets;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected outsider to see 0 wallets, saw %', v_count;
  END IF;

  SELECT count(*) INTO v_count FROM public.transactions;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected outsider to see 0 transactions, saw %', v_count;
  END IF;
END $$;

ROLLBACK;
