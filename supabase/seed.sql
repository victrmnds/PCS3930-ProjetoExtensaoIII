-- Dados de exemplo para o banco local (supabase db reset).
-- Duas contas de teste: idoso@tomei.test e responsavel@tomei.test, senha "tomei123".
-- Use só no ambiente local: nunca rode este arquivo num projeto real.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  (
    '00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
    'authenticated', 'authenticated', 'idoso@tomei.test', crypt('tomei123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    '{"nome":"Dona Maria","perfil":"idoso","consentimento":true}', now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222',
    'authenticated', 'authenticated', 'responsavel@tomei.test', crypt('tomei123', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    '{"nome":"Carlos","perfil":"responsavel","consentimento":true}', now(), now(), '', '', '', ''
  );

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.email in ('idoso@tomei.test', 'responsavel@tomei.test');

insert into public.vinculos (idoso_id, responsavel_id)
values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');

insert into public.remedios (id, idoso_id, nome, dosagem, observacoes, criado_por)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'Losartana', '50 mg, 1 comprimido', 'Tomar com água', '22222222-2222-4222-8222-222222222222'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'Metformina', '850 mg, 1 comprimido', 'Depois do almoço', '22222222-2222-4222-8222-222222222222');

insert into public.horarios (remedio_id, hora, recorrencia)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '08:00', 'diaria'),
  ('aaaaaaaa-0000-4000-8000-000000000001', '20:00', 'diaria'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '13:00', 'diaria');
