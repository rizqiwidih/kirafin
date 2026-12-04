-- Migration 018: reject stale Last-Write-Wins updates.
-- Returning OLD from a BEFORE UPDATE trigger discards the stale write.
-- Tables missing updated_at or updated_by_device_id are handled by probing the row JSON,
-- so older timestamps are still rejected when the device tie-breaker is unavailable.

CREATE OR REPLACE FUNCTION public.reject_stale_lww_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  old_row JSONB;
  new_row JSONB;
  old_updated_at TIMESTAMPTZ;
  new_updated_at TIMESTAMPTZ;
  old_device TEXT;
  new_device TEXT;
BEGIN
  old_row := to_jsonb(OLD);
  new_row := to_jsonb(NEW);

  IF NOT (old_row ? 'updated_at') OR NOT (new_row ? 'updated_at') THEN
    RETURN NEW;
  END IF;

  old_updated_at := (old_row->>'updated_at')::TIMESTAMPTZ;
  new_updated_at := (new_row->>'updated_at')::TIMESTAMPTZ;

  IF old_updated_at IS NULL OR new_updated_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF new_updated_at < old_updated_at THEN
    RETURN OLD;
  END IF;

  IF new_updated_at = old_updated_at
    AND (old_row ? 'updated_by_device_id')
    AND (new_row ? 'updated_by_device_id') THEN
    old_device := old_row->>'updated_by_device_id';
    new_device := new_row->>'updated_by_device_id';
    IF old_device IS NOT NULL AND new_device IS NOT NULL AND new_device < old_device THEN
      RETURN OLD;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  target_table TEXT;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'workspaces',
    'workspace_members',
    'user_profiles',
    'wallet_groups',
    'wallets',
    'categories',
    'transactions',
    'transaction_splits',
    'budgets',
    'auto_category_rules',
    'recurring_rules',
    'bills_subscriptions',
    'goals',
    'debts_receivables',
    'debt_payments',
    'investment_holdings',
    'allocation_pockets',
    'notification_rules',
    'couple_loans',
    'couple_loan_payments',
    'credit_card_statements',
    'duplicate_dismissals',
    'emoney_terminals'
  ] LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS %I ON public.%I',
      'trg_' || target_table || '_lww_guard',
      target_table
    );
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.reject_stale_lww_update()',
      'trg_' || target_table || '_lww_guard',
      target_table
    );
  END LOOP;
END;
$$;
