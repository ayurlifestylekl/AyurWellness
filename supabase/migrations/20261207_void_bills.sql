-- Voiding a paid bill (admin, or front desk with the admin password).
--
-- A voided bill stays on record, marked VOID with who voided it, when and why,
-- and drops out of the day's takings and sales reports (they count paid bills
-- only). Everything the payment did is undone in the same step:
--   * products go back into stock,
--   * package sessions used on the bill are given back,
--   * packages sold on the bill are cancelled (refused if a session was used),
--   * balances used, deposits paid in and amounts left owing are reversed
--     (refused if a deposit from this bill has since been spent).
-- Safe to run more than once.

ALTER TABLE public.counter_sales ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;
ALTER TABLE public.counter_sales ADD COLUMN IF NOT EXISTS voided_by_staff_id UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.counter_sales ADD COLUMN IF NOT EXISTS void_reason TEXT;

CREATE OR REPLACE FUNCTION public.void_counter_sale(p_sale_id UUID, p_staff_id UUID, p_reason TEXT)
RETURNS public.counter_sales
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale public.counter_sales;
  v_item RECORD;
  v_entry RECORD;
  v_label TEXT;
  v_bal NUMERIC(10,2);
  v_redemption UUID;
BEGIN
  IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'void_reason_required'; END IF;
  SELECT * INTO v_sale FROM public.counter_sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'bill_not_found'; END IF;
  IF v_sale.status <> 'paid' THEN RAISE EXCEPTION 'void_not_paid'; END IF;
  v_label := 'Bill INV-' || lpad(v_sale.bill_no::text, 6, '0');

  -- Packages bought on this bill: cancelled, unless a session has been used.
  IF EXISTS (SELECT 1 FROM public.package_purchases WHERE sale_id = p_sale_id AND sessions_used > 0) THEN
    RAISE EXCEPTION 'void_package_used';
  END IF;
  UPDATE public.package_purchases SET status = 'cancelled' WHERE sale_id = p_sale_id;

  -- Package sessions used on this bill: given back.
  FOR v_item IN SELECT * FROM public.counter_sale_items WHERE sale_id = p_sale_id AND kind = 'package' LOOP
    FOR i IN 1..v_item.quantity LOOP
      SELECT id INTO v_redemption FROM public.package_redemptions
      WHERE package_purchase_id = v_item.package_purchase_id AND notes = v_label
      ORDER BY redeemed_at DESC LIMIT 1;
      IF v_redemption IS NOT NULL THEN
        DELETE FROM public.package_redemptions WHERE id = v_redemption;
        UPDATE public.package_purchases SET sessions_used = GREATEST(sessions_used - 1, 0) WHERE id = v_item.package_purchase_id;
      END IF;
    END LOOP;
  END LOOP;

  -- Products: back into stock.
  FOR v_item IN SELECT * FROM public.counter_sale_items WHERE sale_id = p_sale_id AND kind = 'product' LOOP
    INSERT INTO public.stock_movements (product_id, movement_type, quantity_delta, reason, actor_id, notes)
    VALUES (v_item.product_id, 'returned', v_item.quantity, 'counter_sale_void', p_staff_id, 'Voided ' || v_label);
  END LOOP;

  -- Balances: every entry this bill made is reversed.
  IF v_sale.patient_id IS NOT NULL THEN
    PERFORM 1 FROM public.patients WHERE id = v_sale.patient_id FOR UPDATE;
  END IF;
  FOR v_entry IN
    SELECT kind, SUM(amount) AS amount FROM public.patient_balance_entries
    WHERE sale_id = p_sale_id GROUP BY kind HAVING SUM(amount) <> 0
  LOOP
    IF v_entry.amount > 0 THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_bal FROM public.patient_balance_entries
      WHERE patient_id = v_sale.patient_id AND kind = v_entry.kind;
      IF v_bal < v_entry.amount THEN RAISE EXCEPTION 'void_balance_spent:%', v_entry.kind; END IF;
    END IF;
    INSERT INTO public.patient_balance_entries (patient_id, kind, amount, note, sale_id, staff_id)
    VALUES (v_sale.patient_id, v_entry.kind, -v_entry.amount, 'Voided ' || v_label, p_sale_id, p_staff_id);
  END LOOP;

  UPDATE public.counter_sales
  SET status = 'void',
      voided_at = now(),
      voided_by_staff_id = p_staff_id,
      void_reason = btrim(p_reason),
      updated_at = now()
  WHERE id = p_sale_id
  RETURNING * INTO v_sale;
  RETURN v_sale;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.void_counter_sale(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_counter_sale(UUID, UUID, TEXT) TO service_role;
