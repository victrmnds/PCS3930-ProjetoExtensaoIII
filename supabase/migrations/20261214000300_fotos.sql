-- Tomei: armazenamento das fotos (bucket privado "fotos")
-- Caminhos:
--   <idoso_id>/remedios/<remedio_id>.jpg   foto de referência (RF03)
--   <idoso_id>/doses/<dose_id>.jpg         foto que confirma a tomada (RF07, RN02)
-- Quem acompanha o idoso vê todas as fotos dele (RN07). Fotos de dose são
-- prova da tomada: só o idoso envia e ninguém altera nem apaga.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Converte o primeiro trecho do caminho em uuid, ou nulo se não for um uuid.
create function public.uuid_ou_nulo(p_texto text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_texto::uuid
  end;
$$;

revoke execute on function public.uuid_ou_nulo(text) from public, anon;
grant execute on function public.uuid_ou_nulo(text) to authenticated;

create policy "fotos: ver as de quem acompanho"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'fotos'
    and public.pode_acessar_idoso(public.uuid_ou_nulo((storage.foldername(name))[1]))
  );

create policy "fotos: enviar foto de remédio"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos'
    and (storage.foldername(name))[2] = 'remedios'
    and public.pode_acessar_idoso(public.uuid_ou_nulo((storage.foldername(name))[1]))
  );

create policy "fotos: trocar foto de remédio"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'fotos'
    and (storage.foldername(name))[2] = 'remedios'
    and public.pode_acessar_idoso(public.uuid_ou_nulo((storage.foldername(name))[1]))
  )
  with check (
    bucket_id = 'fotos'
    and (storage.foldername(name))[2] = 'remedios'
    and public.pode_acessar_idoso(public.uuid_ou_nulo((storage.foldername(name))[1]))
  );

create policy "fotos: apagar foto de remédio"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'fotos'
    and (storage.foldername(name))[2] = 'remedios'
    and public.pode_acessar_idoso(public.uuid_ou_nulo((storage.foldername(name))[1]))
  );

create policy "fotos: idoso envia foto de dose"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos'
    and (storage.foldername(name))[2] = 'doses'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
