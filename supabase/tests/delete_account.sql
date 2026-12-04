-- Asserts public.delete_account transfers ownership, retires lone workspaces,
-- and keeps ledger rows with a null author.

BEGIN;

DO $$
DECLARE
  v_owner UUID := '0195a000-0000-7000-8000-000000002101';
  v_member UUID := '0195a000-0000-7000-8000-000000002102';
  v_solo UUID := '0195a000-0000-7000-8000-000000002103';
  v_shared_ws UUID := '0195a000-0000-7000-8000-000000002201';
  v_solo_ws UUID := '0195a000-0000-7000-8000-000000002202';
  v_wallet UUID := '0195a000-0000-7000-8000-000000002301';
  v_tx UUID := '0195a000-0000-7000-8000-000000002401';
  v_count INTEGER;
  v_created_by UUID;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_owner, 'delete-owner@kirafin.test'),
    (v_member, 'delete-member@kirafin.test'),
    (v_solo, 'delete-solo@kirafin.test');

  INSERT INTO public.workspaces (id, name, type, created_by) VALUES
    (v_shared_ws, 'Shared', 'family', v_owner),
    (v_solo_ws, 'Solo', 'personal', v_solo);

  INSERT INTO public.workspace_members (id, workspace_id, user_id, role, joined_at)
  VALUES ('0195a000-0000-7000-8000-000000002501', v_shared_ws, v_member, 'member',
          '2026-01-02T00:00:00Z');

  INSERT INTO public.wallets (id, workspace_id, name, type)
  VALUES (v_wallet, v_shared_ws, 'Main', 'bank');

  INSERT INTO public.transactions (
    id, workspace_id, wallet_id, type, amount_minor, base_amount_minor, occurred_at, created_by
  ) VALUES (v_tx, v_shared_ws, v_wallet, 'expense', 10000, 10000, now(), v_owner);

  PERFORM public.delete_account(v_owner);
  PERFORM public.delete_account(v_solo);

  -- Shared workspace survives with the earliest member as owner.
  SELECT created_by INTO v_created_by FROM public.workspaces WHERE id = v_shared_ws;
  IF v_created_by <> v_member THEN
    RAISE EXCEPTION 'ownership did not transfer to the remaining member';
  END IF;

  SELECT count(*) INTO v_count FROM public.workspace_members
  WHERE workspace_id = v_shared_ws AND user_id = v_member AND role = 'owner' AND deleted_at IS NULL;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'remaining member was not promoted to owner';
  END IF;

  -- Ledger row survives with a null author.
  SELECT count(*) INTO v_count FROM public.transactions
  WHERE id = v_tx AND created_by IS NULL;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'transaction did not survive with a null author';
  END IF;

  -- A workspace with no other member is retired.
  SELECT count(*) INTO v_count FROM public.workspaces
  WHERE id = v_solo_ws AND deleted_at IS NOT NULL AND created_by IS NULL;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'lone workspace was not soft-deleted';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (v_owner, v_solo)) THEN
    RAISE EXCEPTION 'auth users were not deleted';
  END IF;
END $$;

ROLLBACK;
