-- One login for reception and the doctor — Kerala Ayurvedic Lifestyle.
--
-- A "front_desk_doctor" account has the front desk's and the doctor's
-- powers in one login, so someone doing both never signs out to switch.
-- (Admin-only actions still ask for an admin password: see the app.)
--
-- Safe to re-run.

BEGIN;

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin','customer','sales_agent','doctor','front_desk','product_manager','front_desk_doctor'));

-- The role helpers used by row-level policies count the combined role for both jobs.
CREATE OR REPLACE FUNCTION public.is_doctor() RETURNS BOOLEAN
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('doctor','front_desk_doctor')); END; $$;

CREATE OR REPLACE FUNCTION public.is_front_desk() RETURNS BOOLEAN
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('front_desk','front_desk_doctor')); END; $$;

CREATE OR REPLACE FUNCTION public.is_staff() RETURNS BOOLEAN
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid()
                     AND role IN ('admin','doctor','front_desk','front_desk_doctor')); END; $$;

COMMIT;

-- To give someone the combined login, set their role (replace the email):
--   UPDATE public.users SET role = 'front_desk_doctor' WHERE email = 'staff@example.com';
