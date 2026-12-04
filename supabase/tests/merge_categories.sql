-- Asserts merge_categories moves every reference and soft-deletes the source.

BEGIN;

DO $$
DECLARE
  v_owner UUID := '0195a000-0000-7000-8000-000000001101';
  v_ws UUID := '0195a000-0000-7000-8000-000000001201';
  v_wallet UUID := '0195a000-0000-7000-8000-000000001301';
  v_source UUID := '0195a000-0000-7000-8000-000000001401';
  v_target UUID := '0195a000-0000-7000-8000-000000001402';
  v_tx UUID := '0195a000-0000-7000-8000-000000001501';
  v_count INTEGER;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (v_owner, 'merge-owner@kirafin.test');
  INSERT INTO public.workspaces (id, name, type, created_by)
  VALUES (v_ws, 'Merge Test', 'personal', v_owner);

  INSERT INTO public.wallets (id, workspace_id, name, type)
  VALUES (v_wallet, v_ws, 'Main', 'bank');

  INSERT INTO public.categories (id, workspace_id, name, tx_kind, icon_key)
  VALUES
    (v_source, v_ws, 'Coffee', 'expense', 'coffee'),
    (v_target, v_ws, 'Food', 'expense', 'food');

  INSERT INTO public.transactions (
    id, workspace_id, wallet_id, category_id, type, amount_minor,
    base_amount_minor, occurred_at, created_by
  ) VALUES (v_tx, v_ws, v_wallet, v_source, 'expense', 10000, 10000, now(), v_owner);

  INSERT INTO public.transaction_splits (
    id, workspace_id, transaction_id, category_id, amount_minor
  ) VALUES ('0195a000-0000-7000-8000-000000001502', v_ws, v_tx, v_source, 10000);

  INSERT INTO public.budgets (id, workspace_id, category_id, cycle_key, limit_minor)
  VALUES ('0195a000-0000-7000-8000-000000001503', v_ws, v_source, '2026-12', 500000);

  INSERT INTO public.auto_category_rules (id, workspace_id, pattern, category_id)
  VALUES ('0195a000-0000-7000-8000-000000001504', v_ws, 'COFFEE', v_source);

  INSERT INTO public.recurring_rules (
    id, workspace_id, wallet_id, category_id, type, title, amount_minor, cadence, next_run_at
  ) VALUES (
    '0195a000-0000-7000-8000-000000001505', v_ws, v_wallet, v_source,
    'expense', 'Coffee', 20000, 'monthly', now()
  );

  INSERT INTO public.bills_subscriptions (
    id, workspace_id, wallet_id, category_id, name, amount_minor, billing_day, next_due_date
  ) VALUES (
    '0195a000-0000-7000-8000-000000001506', v_ws, v_wallet, v_source,
    'Coffee club', 50000, 1, now()
  );

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);

  PERFORM public.merge_categories(v_source, v_target);

  SELECT count(*) INTO v_count FROM public.transactions WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'transaction reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.transaction_splits WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'split reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.budgets WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'budget reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.auto_category_rules WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'rule reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.recurring_rules WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'recurring reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.bills_subscriptions WHERE category_id = v_target;
  IF v_count <> 1 THEN RAISE EXCEPTION 'bill reference not moved'; END IF;

  SELECT count(*) INTO v_count FROM public.categories
  WHERE id = v_source AND deleted_at IS NOT NULL;
  IF v_count <> 1 THEN RAISE EXCEPTION 'source category was not soft-deleted'; END IF;

  IF EXISTS (SELECT 1 FROM public.transactions WHERE category_id = v_source) THEN
    RAISE EXCEPTION 'orphan transaction reference remains';
  END IF;
END $$;

ROLLBACK;
