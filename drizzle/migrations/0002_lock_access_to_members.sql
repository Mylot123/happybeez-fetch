CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS "Authenticated can read library photos" ON public.library_photos;
DROP POLICY IF EXISTS "Authenticated can read library-photos" ON storage.objects;
CREATE POLICY "Org members can read library-photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'library-photos' AND EXISTS (SELECT 1 FROM public.organization_members m WHERE m.user_id = auth.uid()));