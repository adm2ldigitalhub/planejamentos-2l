-- Rode este script inteiro no Supabase: SQL Editor > New query > Run
-- Pode rodar de novo sempre que ele for atualizado: nada que já existe é apagado.

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  calendar_name text default '',
  plan text default 'Personalizado',
  videos int default 0,
  arts int default 0,
  traffic boolean default false,
  social boolean default true,
  created_at timestamptz default now()
);
-- o que a equipe toda vê na ficha do cliente
alter table clients add column if not exists status text default 'ativo';  -- onboarding, ativo, pausado, encerrado
alter table clients add column if not exists due_day int;                  -- dia do vencimento (10, 20, 30…)
alter table clients add column if not exists start_date date;
alter table clients add column if not exists pkg_notes text default '';
alter table clients add column if not exists parceiro boolean not null default false;  -- cliente "não pagante" (atendido sem cobrança); só o administrador vê
alter table clients add column if not exists segmento text not null default 'outros';  -- veiculos, oficina, imoveis, outros (decide a pasta 06 no Drive)

-- regra: nome do cliente sempre em caixa alta (acentos também)
create or replace function nome_maiusculo(t text) returns text language sql immutable as $$
  select upper(translate(btrim(regexp_replace(t, '\s+', ' ', 'g')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ'))
$$;
create or replace function clients_nome_maiusculo() returns trigger language plpgsql as $$
begin new.name := nome_maiusculo(new.name); return new; end $$;
drop trigger if exists nome_maiusculo on clients;
create trigger nome_maiusculo before insert or update of name on clients
for each row execute function clients_nome_maiusculo();
update clients set name = nome_maiusculo(name) where name <> nome_maiusculo(name);

create table if not exists plans (
  client_id uuid not null references clients(id) on delete cascade,
  month text not null,                 -- formato 2026-11
  arts jsonb default '[]'::jsonb,
  recordings jsonb default '[]'::jsonb,
  notes text default '',
  sent boolean default false,
  updated_at timestamptz default now(),
  primary key (client_id, month)
);

create table if not exists settings (
  id int primary key default 1,
  data jsonb default '{}'::jsonb
);

-- O que cada login pode usar. Quem não está aqui não vê nada.
--   planejamentos  planejamento do mês (cadastra cliente e pacote)
--   clientes       aba Clientes, sem valores
--   contratos      valores, dados do contrato e formulário do cliente
--   esteira        esteira de posts
--   acessos        cria logins e define o que cada um pode usar (administrador)
-- Depois do primeiro acesso, tudo isso se muda no site, em Ajustes > Acessos.
create table if not exists team (
  email text primary key,
  role text not null default 'equipe'
);
alter table team drop constraint if exists team_role_check;
alter table team add column if not exists nome text default '';
alter table team add column if not exists perms text[];
update team set perms = case role
    when 'admin' then array['planejamentos','clientes','contratos','esteira','acessos']
    when 'planejamento' then array['planejamentos']
    else array['planejamentos','clientes'] end
  where perms is null;
-- o administrador principal sempre tem tudo
insert into team (email, role, nome, perms)
values ('adm@2ldigitalhub.com', 'admin', 'Administrador', array['planejamentos','clientes','contratos','esteira','acessos'])
on conflict (email) do update set perms = excluded.perms, role = 'admin';

-- Dados do contrato e cadastrais (valores, CPF, endereço…): só administrador
create table if not exists client_private (
  client_id uuid primary key references clients(id) on delete cascade,
  data jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- Links do formulário que o cliente preenche
create table if not exists client_forms (
  token uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  created_at timestamptz default now(),
  submitted_at timestamptz
);

create or replace function my_perms() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select perms from team where lower(email) = lower(auth.jwt() ->> 'email')), '{}')
$$;
create or replace function has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select p = any (my_perms())
$$;
-- administrador = quem gerencia os acessos (usado também pela esteira)
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select has_perm('acessos')
$$;
-- versão antiga do site
create or replace function my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when has_perm('contratos') then 'admin' when has_perm('clientes') then 'equipe' else 'planejamento' end
$$;

-- grava só os campos alterados, sem apagar o que o cliente mandou pelo formulário
create or replace function merge_private(cid uuid, patch jsonb) returns jsonb
language sql security invoker set search_path = public as $$
  insert into client_private (client_id, data) values (cid, patch)
  on conflict (client_id) do update set data = client_private.data || excluded.data, updated_at = now()
  returning data
$$;

-- Formulário público: só funciona com o link (token) e só uma vez
create or replace function onboarding_info(t uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', c.name, 'submitted', f.submitted_at is not null)
  from client_forms f join clients c on c.id = f.client_id where f.token = t
$$;

create or replace function submit_onboarding(t uuid, payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare cid uuid; clean jsonb;
begin
  select client_id into cid from client_forms where token = t and submitted_at is null for update;
  if cid is null then return false; end if;
  select coalesce(jsonb_object_agg(key, to_jsonb(left(value #>> '{}', 300))), '{}'::jsonb) into clean
  from jsonb_each(payload)
  where jsonb_typeof(value) = 'string' and key = any (array[
    'razão social','CNPJ contratante','nome fantasia','endereço','cidade','estado','CEP',
    'nome do representante legal','CPF do representante legal','e-mail do representante','data de nascimento',
    'nome do financeiro','contato do financeiro']);
  insert into client_private (client_id, data) values (cid, clean)
  on conflict (client_id) do update set data = client_private.data || excluded.data, updated_at = now();
  update client_forms set submitted_at = now() where token = t;
  return true;
end $$;

revoke all on function onboarding_info(uuid) from public;
revoke all on function submit_onboarding(uuid, jsonb) from public;
grant execute on function onboarding_info(uuid) to anon, authenticated;
grant execute on function submit_onboarding(uuid, jsonb) to anon, authenticated;

-- Cada parte só abre para quem tem a permissão dela.
alter table clients        enable row level security;
alter table plans          enable row level security;
alter table settings       enable row level security;
alter table team           enable row level security;
alter table client_private enable row level security;
alter table client_forms   enable row level security;

drop policy if exists "equipe" on clients;
drop policy if exists "equipe le" on clients;
drop policy if exists "equipe cria" on clients;
drop policy if exists "equipe edita" on clients;
drop policy if exists "admin apaga" on clients;
drop policy if exists "equipe" on plans;
drop policy if exists "equipe" on settings;
drop policy if exists "proprio ou admin" on team;
drop policy if exists "admin" on team;
drop policy if exists "admin" on client_private;
drop policy if exists "admin" on client_forms;
drop policy if exists "le" on settings;
drop policy if exists "grava" on settings;
create policy "equipe le"    on clients for select to authenticated using (cardinality(my_perms()) > 0);
create policy "equipe cria"  on clients for insert to authenticated with check (has_perm('planejamentos') or has_perm('clientes'));
create policy "equipe edita" on clients for update to authenticated using (has_perm('planejamentos') or has_perm('clientes')) with check (has_perm('planejamentos') or has_perm('clientes'));
create policy "admin apaga"  on clients for delete to authenticated using (has_perm('clientes'));
create policy "equipe" on plans    for all to authenticated using (has_perm('planejamentos')) with check (has_perm('planejamentos'));
create policy "le"     on settings for select to authenticated using (true);
create policy "grava"  on settings for all to authenticated using (has_perm('planejamentos')) with check (has_perm('planejamentos'));
create policy "proprio ou admin" on team for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email') or has_perm('acessos'));
create policy "admin" on team           for all to authenticated using (has_perm('acessos')) with check (has_perm('acessos'));
create policy "admin" on client_private for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
create policy "admin" on client_forms   for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));

-- Pasta das artes (as imagens abrem por link, para o arquivo do cliente funcionar)
insert into storage.buckets (id, name, public)
values ('artes', 'artes', true)
on conflict (id) do nothing;

drop policy if exists "equipe le artes" on storage.objects;
drop policy if exists "equipe envia artes" on storage.objects;
drop policy if exists "equipe apaga artes" on storage.objects;
-- só quem faz planejamento (ou o admin) mexe nas artes; o link público das imagens continua abrindo
create policy "artes le"    on storage.objects for select to authenticated using (bucket_id = 'artes' and (public.has_perm('planejamentos') or public.is_admin()));
create policy "artes envia" on storage.objects for insert to authenticated with check (bucket_id = 'artes' and (public.has_perm('planejamentos') or public.is_admin()));
create policy "artes apaga" on storage.objects for delete to authenticated using (bucket_id = 'artes' and (public.has_perm('planejamentos') or public.is_admin()));
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp'], file_size_limit = 10485760 where id = 'artes';

-- ===== CONTRATOS (gerados pela AURIA, assinados pelo gov.br) =====
-- doc_modelos: cada .docx enviado em Contratos > Modelos (versões ficam guardadas)
-- documentos: cada contrato/termo gerado, com a situação e os PDFs assinados
create table if not exists doc_modelos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  nome text not null default '',
  path text not null,
  tokens text[] not null default '{}',
  criado_em timestamptz not null default now(),
  criado_por text default ''
);
create table if not exists documentos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  client_id uuid references clients(id) on delete set null,
  parte text not null default '',
  campos jsonb not null default '{}',
  modelo_id uuid references doc_modelos(id) on delete set null,
  status text not null default 'gerado',
  arquivos jsonb not null default '[]',
  historico jsonb not null default '[]',
  obs text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table doc_modelos enable row level security;
alter table documentos enable row level security;
drop policy if exists "admin" on doc_modelos;
drop policy if exists "admin" on documentos;
create policy "admin" on doc_modelos for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
create policy "admin" on documentos  for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
insert into storage.buckets (id, name, public) values ('contratos','contratos', false) on conflict (id) do nothing;
drop policy if exists "contratos admin" on storage.objects;
create policy "contratos admin" on storage.objects for all to authenticated
  using (bucket_id = 'contratos' and has_perm('contratos')) with check (bucket_id = 'contratos' and has_perm('contratos'));

-- ===== COLABORADORES (aba Equipe; dados pessoais, só para quem tem "contratos") =====
create table if not exists colaboradores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cargo text not null default '',
  setor text not null default '',
  admissao date,
  tipo_contrato text not null default 'PJ',
  status text not null default 'ativo',
  dados jsonb not null default '{}',   -- CPF, CNPJ, razão social, endereço, telefone, nascimento, emergência, valor mensal...
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table colaboradores enable row level security;
drop policy if exists "admin" on colaboradores;
create policy "admin" on colaboradores for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));

-- inventário da empresa (itens emprestados aos prestadores pelo termo de comodato)
create table if not exists inventario (
  id uuid primary key default gen_random_uuid(),
  codigo text not null default '',       -- ID da planilha (para reimportar sem duplicar)
  descricao text not null,
  categoria text not null default '',
  local text not null default '',        -- localização ou responsável
  quantidade int not null default 1,
  status text not null default '',
  valor numeric,
  serie text not null default '',        -- modelo / nº de série
  aquisicao text not null default '',
  obs text not null default '',
  conferido_em timestamptz,             -- marcado no modo conferência
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table inventario enable row level security;
drop policy if exists "admin" on inventario;
create policy "admin" on inventario for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
alter table documentos add column if not exists colaborador_id uuid references colaboradores(id) on delete set null;


-- ===== FORMULÁRIOS (cliente, colaborador e link geral) =====
-- client_forms: cada link. client_id/colaborador_id = link de uma pessoa (vale uma vez);
-- geral = link aberto (vale várias vezes; a resposta chega sem vínculo e você liga ao cliente/colaborador).
-- form_respostas: tudo que chega, com "visto" para o contador e o aviso por e-mail.
create extension if not exists pg_net;
alter table client_forms alter column client_id drop not null;
alter table client_forms add column if not exists tipo text not null default 'cliente';
alter table client_forms add column if not exists colaborador_id uuid references colaboradores(id) on delete cascade;
alter table client_forms add column if not exists geral boolean not null default false;
alter table client_forms add column if not exists nome text not null default '';
create table if not exists form_respostas (
  id uuid primary key default gen_random_uuid(),
  token uuid references client_forms(token) on delete set null,
  tipo text not null default 'cliente',
  client_id uuid references clients(id) on delete set null,
  colaborador_id uuid references colaboradores(id) on delete set null,
  dados jsonb not null default '{}',
  criado_em timestamptz not null default now(),
  visto_em timestamptz,
  avisado_em timestamptz
);
alter table form_respostas enable row level security;
drop policy if exists "admin" on form_respostas;
create policy "admin" on form_respostas for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
create or replace function onboarding_info(t uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', coalesce(c.name, p.nome, f.nome, ''), 'submitted', f.submitted_at is not null and not f.geral,
                           'tipo', f.tipo, 'geral', f.geral)
  from client_forms f left join clients c on c.id = f.client_id left join colaboradores p on p.id = f.colaborador_id
  where f.token = t
$$;
create or replace function submit_onboarding(t uuid, payload jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare f client_forms; clean jsonb; ks text[]; d jsonb;
begin
  select * into f from client_forms where token = t for update;
  if f.token is null or (f.submitted_at is not null and not f.geral) then return false; end if;
  -- link geral: no máximo 30 respostas por hora (evita abuso)
  if f.geral and (select count(*) from form_respostas where token = t and criado_em > now() - interval '1 hour') >= 30 then return false; end if;
  ks := case when f.tipo = 'colaborador' then array['nome completo','CPF','data de nascimento','telefone','e-mail','endereço','cidade','estado','CEP',
              'CNPJ','razão social','contato de emergência','parentesco de emergência','telefone de emergência','chave pix']
         else array['nome da loja','razão social','CNPJ contratante','nome fantasia','endereço','cidade','estado','CEP',
              'nome do representante legal','CPF do representante legal','e-mail do representante','data de nascimento',
              'nome do financeiro','contato do financeiro'] end;
  select coalesce(jsonb_object_agg(key, to_jsonb(left(value #>> '{}', 300))), '{}'::jsonb) into clean
  from jsonb_each(payload) where jsonb_typeof(value) = 'string' and key = any (ks);
  insert into form_respostas (token, tipo, client_id, colaborador_id, dados) values (t, f.tipo, f.client_id, f.colaborador_id, clean);
  if f.client_id is not null then
    insert into client_private (client_id, data) values (f.client_id, clean - 'nome da loja')
    on conflict (client_id) do update set data = client_private.data || excluded.data, updated_at = now();
  elsif f.colaborador_id is not null then
    d := jsonb_strip_nulls(jsonb_build_object(
      'cpf', clean->>'CPF', 'nascimento', clean->>'data de nascimento', 'telefone', clean->>'telefone', 'email', clean->>'e-mail',
      'endereco', nullif(concat_ws(', ', nullif(clean->>'endereço',''), nullif(concat_ws('/', nullif(clean->>'cidade',''), nullif(clean->>'estado','')),''), 'CEP ' || nullif(clean->>'CEP','')),''),
      'cnpj', nullif(clean->>'CNPJ',''), 'razao', nullif(clean->>'razão social',''), 'emergencia', nullif(concat_ws(' ', nullif(clean->>'contato de emergência',''), '(' || nullif(clean->>'parentesco de emergência','') || ')', nullif(clean->>'telefone de emergência','')),''), 'pix', nullif(clean->>'chave pix','')));
    update colaboradores set dados = dados || d, atualizado_em = now() where id = f.colaborador_id;
  end if;
  if not f.geral then update client_forms set submitted_at = now() where token = t; end if;
  return true;
end $$;
revoke all on function submit_onboarding(uuid, jsonb) from public;
revoke all on function onboarding_info(uuid) from public;
grant execute on function onboarding_info(uuid) to anon, authenticated;
grant execute on function submit_onboarding(uuid, jsonb) to anon, authenticated;

-- aviso por e-mail: ao chegar uma resposta, chama o script do Google (que confere aqui antes de mandar)
create or replace function aviso_form(rid uuid) returns json
language plpgsql security definer set search_path = public as $$
declare r form_respostas; nome text;
begin
  update form_respostas set avisado_em = now() where id = rid and avisado_em is null and criado_em > now() - interval '15 minutes'
  returning * into r;
  if r.id is null then return null; end if;
  nome := coalesce((select name from clients where id = r.client_id), (select p.nome from colaboradores p where p.id = r.colaborador_id),
                   r.dados->>'nome da loja', r.dados->>'razão social', r.dados->>'nome completo', '');
  return json_build_object('tipo', r.tipo, 'nome', nome, 'vinculado', r.client_id is not null or r.colaborador_id is not null);
end $$;
revoke all on function aviso_form(uuid) from public;
grant execute on function aviso_form(uuid) to anon, authenticated;
create or replace function form_resposta_aviso() returns trigger
language plpgsql security definer set search_path = public as $$
declare url text;
begin
  -- aviso sai do script de contratos (conta adm); se o aviso falhar, a resposta é salva mesmo assim
  -- (o pg_net só aceita Content-Type application/json; com text/plain dava erro e o formulário não enviava)
  begin
    select data->>'contratos_script_url' into url from esteira_config where id = 1;
    if coalesce(url, '') <> '' then
      perform net.http_post(url := url, body := jsonb_build_object('acao', 'aviso', 'id', new.id),
                            headers := '{"Content-Type": "application/json"}'::jsonb);
    end if;
  exception when others then
    raise warning 'aviso do formulário não saiu: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists form_resposta_aviso on form_respostas;
create trigger form_resposta_aviso after insert on form_respostas for each row execute function form_resposta_aviso();

-- ===== segmento do cliente para o script do Drive (rotina diária) =====
-- devolve só o ID da pasta do cliente no Drive e o segmento; o script usa para criar (ou não) a pasta 06.CARROS / 06.IMÓVEIS
alter table clients drop constraint if exists clients_segmento_check;
alter table clients add constraint clients_segmento_check check (segmento in ('veiculos','oficina','imoveis','outros'));
create or replace function drive_segmentos() returns table(pasta text, segmento text)
language sql stable security definer set search_path = public as $$
  select l.drive_pasta_id, c.segmento from esteira_lojas l join clients c on c.id = l.client_id
  where coalesce(l.drive_pasta_id,'') <> ''
$$;
revoke all on function drive_segmentos() from public;
grant execute on function drive_segmentos() to anon, authenticated;

-- ===== CS (Customer Success): rodadas de ligação, contato do cliente e registros de cada ligação =====
create table if not exists cs_rodadas (id uuid primary key default gen_random_uuid(), nome text not null, inicio timestamptz not null default now());
create table if not exists cs_clientes (
  client_id uuid primary key references clients(id) on delete cascade,
  contato_nome text not null default '', contato_tel text not null default '', atualizado_em timestamptz not null default now());
create table if not exists cs_contatos (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  rodada_id uuid references cs_rodadas(id) on delete set null,
  autor text not null default '',
  resultado text not null,                 -- atendeu | nao_atendeu | remarcar
  saude text not null default '',          -- otimo | bom | regular | ruim | critico
  nps int, respostas jsonb not null default '{}',
  obs text not null default '', pendencias text not null default '', resumo text not null default '',
  retorno_em timestamptz, audio_path text not null default '', transcricao text not null default '',
  criado_em timestamptz not null default now());
create index if not exists cs_contatos_cliente on cs_contatos(client_id, criado_em desc);
alter table cs_contatos add column if not exists gcal_id text not null default '';   -- lembrete de retorno criado na Google Agenda
alter table cs_rodadas enable row level security;
alter table cs_clientes enable row level security;
alter table cs_contatos enable row level security;
drop policy if exists "cs" on cs_rodadas;  create policy "cs" on cs_rodadas  for all to authenticated using (has_perm('cs')) with check (has_perm('cs'));
drop policy if exists "cs" on cs_clientes; create policy "cs" on cs_clientes for all to authenticated using (has_perm('cs')) with check (has_perm('cs'));
drop policy if exists "cs" on cs_contatos; create policy "cs" on cs_contatos for all to authenticated using (has_perm('cs')) with check (has_perm('cs'));
-- gravações das ligações (bucket privado "cs")
insert into storage.buckets (id, name, public) values ('cs', 'cs', false) on conflict (id) do nothing;
drop policy if exists "cs gravacoes" on storage.objects;
create policy "cs gravacoes" on storage.objects for all to authenticated
  using (bucket_id = 'cs' and has_perm('cs')) with check (bucket_id = 'cs' and has_perm('cs'));

-- ===================== POSTAGENS (controle semanal da social media) =====================
-- Metas e responsável por cliente; sem linha aqui, a AURIA usa o pacote do cliente (artes/vídeos por mês).
create table if not exists post_clientes (
  client_id text primary key references clients(id) on delete cascade,
  resp text default '', obs text default '',
  arte jsonb, video jsonb,               -- {min, max?, per: sem|quinz|mes, mensal?} ou {livre:true}
  inicio date, oculto boolean default false, configurado boolean default true,
  atualizado_em timestamptz default now()
);
-- cada caixinha ticada = uma postagem (arte ou vídeo) num dia
create table if not exists post_marcas (
  id uuid primary key default gen_random_uuid(),
  client_id text references clients(id) on delete cascade,
  tipo text check (tipo in ('arte','video')), dia date not null,
  autor text default '', em timestamptz default now()
);
-- cada "+ pronto" = uma arte ou vídeo pronto para postar no mês (aaaa-mm)
create table if not exists post_prontos (
  id uuid primary key default gen_random_uuid(),
  client_id text references clients(id) on delete cascade,
  tipo text check (tipo in ('arte','video')), mes text not null,
  autor text default '', em timestamptz default now()
);
alter table post_clientes enable row level security;
alter table post_marcas   enable row level security;
alter table post_prontos  enable row level security;
drop policy if exists "postagens" on post_clientes; create policy "postagens" on post_clientes for all to authenticated using (has_perm('postagens') or has_perm('coordenacao')) with check (has_perm('postagens') or has_perm('coordenacao'));
drop policy if exists "postagens" on post_marcas;   create policy "postagens" on post_marcas   for all to authenticated using (has_perm('postagens')) with check (has_perm('postagens'));
drop policy if exists "postagens" on post_prontos;  create policy "postagens" on post_prontos  for all to authenticated using (has_perm('postagens')) with check (has_perm('postagens'));
alter table post_clientes add column if not exists clickup_list text, add column if not exists clickup_nome text;   -- lista do ClickUp do cliente
alter table post_marcas add column if not exists pacote text;   -- pacote escolhido à mão (aaaa-mm do mês em que o ciclo fecha); vazio = pela data
alter table post_clientes add column if not exists equipe jsonb;   -- equipe do cliente no ClickUp (ids): {social, designer, filmmaker, editor}
-- respostas do ClickUp guardadas por alguns minutos (só a função clickup lê e grava)
create table if not exists clickup_cache (chave text primary key, dados jsonb not null default '{}'::jsonb, em timestamptz not null default now());
alter table clickup_cache enable row level security;
-- quem já tinha Planejamentos ganhou Postagens quando a permissão foi criada
update team set perms = array_append(perms, 'postagens') where 'planejamentos' = any(perms) and not ('postagens' = any(perms));

-- ===== onboarding: novos segmentos e dados da empresa para a coordenação =====
alter table clients drop constraint if exists clients_segmento_check;
alter table clients add constraint clients_segmento_check check (segmento in ('veiculos','oficina','imoveis','consorcio','protecao','outros'));

-- coordenação vê e edita só os dados da empresa (razão social, CNPJ, endereço, representante, financeiro); valores ficam só com o administrador
create or replace function empresa_campos() returns text[]
language sql immutable as $$
  select array['razão social','CNPJ contratante','nome fantasia','endereço','cidade','estado','CEP',
    'nome do representante legal','CPF do representante legal','e-mail do representante','nome do financeiro','contato do financeiro']
$$;
create or replace function empresa_listar() returns table(client_id uuid, data jsonb)
language sql stable security definer set search_path = public as $$
  select p.client_id,
    case when has_perm('contratos') then p.data
      else coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(p.data) e where e.key = any (empresa_campos())), '{}'::jsonb) end
  from client_private p
  where has_perm('contratos') or has_perm('coordenacao')
$$;
create or replace function empresa_salvar(cid uuid, patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare limpo jsonb; tudo jsonb;
begin
  if not (has_perm('contratos') or has_perm('coordenacao')) then raise exception 'sem permissão'; end if;
  limpo := case when has_perm('contratos') then patch
    else coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(patch) e where e.key = any (empresa_campos())), '{}'::jsonb) end;
  insert into client_private (client_id, data) values (cid, limpo)
  on conflict (client_id) do update set data = client_private.data || excluded.data, updated_at = now()
  returning data into tudo;
  return case when has_perm('contratos') then tudo
    else coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(tudo) e where e.key = any (empresa_campos())), '{}'::jsonb) end;
end $$;
revoke all on function empresa_listar() from public, anon;
revoke all on function empresa_salvar(uuid, jsonb) from public, anon;
grant execute on function empresa_listar() to authenticated;
grant execute on function empresa_salvar(uuid, jsonb) to authenticated;

-- ===== Link do cliente (planejamento sem login, só leitura, a partir de janeiro de 2027) =====
alter table clients add column if not exists link_token uuid not null default gen_random_uuid();
create unique index if not exists clients_link_token_idx on clients(link_token);
alter table plans add column if not exists pub_html text;
alter table plans add column if not exists pub_em timestamptz;
create or replace function cliente_link(t uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nome', c.name,
    'wa', coalesce((select s.data->>'wa_correcoes' from settings s where s.id = 1), '554391282063'),
    'meses', coalesce((select json_agg(json_build_object('mes', p.month, 'html', p.pub_html, 'em', p.pub_em) order by p.month)
                       from plans p where p.client_id = c.id and p.month >= '2027-01' and p.pub_html is not null), '[]'::json))
  from clients c where c.link_token = t and coalesce(c.status,'') <> 'inativo'
$$;
revoke all on function cliente_link(uuid) from public;
grant execute on function cliente_link(uuid) to anon, authenticated;
-- (migração cliente_resumo_link, 14/12/2026) Quadro fixo do topo do link do cliente:
--   impl_nome(texto) → nome limpo para achar a tarefa na lista IMPLEMENTAÇÃO (clickup_cache 'implantacao'), como o implNm do site
--   cliente_resumo(t) → plano, pacote, situação, combinado de gravação, contrato, reunião de onboarding e etapa da implementação
--   (sem valores, inadimplência nem observações internas). Próximas gravações: função "agenda" com { link: token }, sem login.
-- (migração cliente_link_nome) Nome no endereço do link: /p/miguel-veiculos#token (p/pagina.php) e capa /p/capa/<nome>.png (p/capa/img.php)
--   link_slug(nome) → "miguel-veiculos" (o planejar.js usa a mesma regra); cliente_capa(slug) → só o nome do cliente ativo
-- (migrações clientes_logo, clientes_logo_fundo) Logo do cliente: clients.logo (endereço) e clients.logo_fundo (cor do selo);
--   bucket público "logos" (envia/troca/apaga: planejamentos ou clientes); cliente_capa_info(slug) → nome, logo e cor; cliente_resumo traz logo
-- (migrações cliente_mes_auto, agenda_foto_cron) Planejamento automático do link: cliente_gravacoes (foto da agenda por cliente,
--   do dia 1º do mês atual ao fim do mês que vem), gravada pela função agenda (acao "foto") todo dia às 6h (cron agenda-foto, 9h UTC,
--   agenda_foto_disparar com x-cron-secret do cofre). cliente_mes(token) → gravações da foto, folgas (settings.data.folgas: [{de, ate, nome}]),
--   e as artes do mês atual e do próximo (plans.arts) com o status da tarefa no ClickUp (clickup_cache 'tarefas').
create table if not exists cliente_gravacoes (client_id uuid primary key references clients(id) on delete cascade, gravacoes jsonb not null default '[]'::jsonb, em timestamptz not null default now());
alter table cliente_gravacoes enable row level security;
-- definição em vigor em 16/12/2026 (copiada do banco)
create or replace function cliente_mes(t uuid) returns json
language sql stable security definer set search_path = public as $$
with c as (select id from clients where link_token = t and coalesce(status,'') not in ('inativo','encerrado')),
br as (select (now() at time zone 'America/Sao_Paulo')::date d),
ms as (select to_char(d,'YYYY-MM') m0, to_char(date_trunc('month', d) + interval '1 month','YYYY-MM') m1 from br),
cu as (select x->>'id' id, x->>'status' st, x->>'tipo' tp, nullif(x->>'prazo','')::bigint prazo
       from clickup_cache k, jsonb_array_elements(k.dados->'tarefas') x where k.chave = 'tarefas')
select json_build_object(
  'hoje', (select d from br),
  'gravacoes', (select g.gravacoes from cliente_gravacoes g join c on g.client_id = c.id),
  'grav_em', (select g.em from cliente_gravacoes g join c on g.client_id = c.id),
  'folgas', (select s.data->'folgas' from settings s where s.id = 1),
  'meses', (select json_agg(json_build_object(
      'mes', mm.m,
      'pub', exists(select 1 from plans p join c on p.client_id = c.id where p.month = mm.m and p.pub_html is not null),
      'artes', coalesce((select json_agg(json_build_object('url', e.a->>'url', 'nome', e.a->>'nome', 'legenda', e.a->>'caption',
                  'semana', nullif(e.a->>'week','')::int,
                  'cards', (select json_agg(z->>'url') from jsonb_array_elements(coalesce(e.a->'cards','[]'::jsonb)) z where z->>'url' like 'https://%'),
                  'status', cu.st, 'tipo', cu.tp, 'prazo', cu.prazo) order by e.ord)
                from plans p join c on p.client_id = c.id
                cross join lateral jsonb_array_elements(coalesce(p.arts,'[]'::jsonb)) with ordinality e(a, ord)
                left join cu on cu.id = nullif(e.a->>'cu','')
                where p.month = mm.m and coalesce((e.a->>'gone')::boolean, false) = false and e.a->>'url' like 'https://%'), '[]'::json)
    ) order by mm.m) from ms cross join lateral (values (ms.m0), (ms.m1)) mm(m))
) from c
$$;
revoke all on function cliente_mes(uuid) from public;
grant execute on function cliente_mes(uuid) to anon, authenticated;

-- ===== Clientes: ilimitados, primeiro vencimento, aviso prévio e tarefa de implementação =====
alter table clients add column if not exists arts_unl boolean default false;
alter table clients add column if not exists videos_unl boolean default false;
alter table clients add column if not exists first_due date;
alter table clients add column if not exists end_date date;
alter table clients add column if not exists aviso_em date;
alter table clients add column if not exists impl_task text;


-- ===== NOTIFICAÇÕES E INÍCIO POR PESSOA =====
create table if not exists notificacoes (
  id bigserial primary key, tipo text not null, titulo text not null, texto text not null default '',
  client_id uuid references clients(id) on delete cascade, publico text not null default 'todos', por text not null default '',
  criado_em timestamptz not null default now());
create index if not exists notificacoes_criado_idx on notificacoes(criado_em desc);
alter table notificacoes enable row level security;
drop policy if exists "ler" on notificacoes;
create policy "ler" on notificacoes for select to authenticated using (
  (publico = 'todos' and (select count(*) from team t where lower(t.email) = lower(auth.jwt()->>'email')) > 0)
  or (publico = 'coord' and (has_perm('coordenacao') or has_perm('contratos')))
  or (publico = 'admin' and has_perm('contratos')));
create or replace function notif_quem() returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select split_part(t.nome,' ',1) from team t where lower(t.email) = lower(auth.jwt()->>'email')),''), '') $$;
create or replace function notif_status_nome(s text) returns text language sql immutable as $$
  select case coalesce(s,'') when 'onboarding' then 'Em iniciação' when 'ativo' then 'Ativo' when 'aviso' then 'Em aviso prévio'
    when 'pausado' then 'Em pausa' when 'encerrado' then 'Inativo' else coalesce(nullif(s,''),'sem situação') end $$;
create or replace function notif_clients() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into notificacoes(tipo,titulo,texto,client_id,por) values ('novo','Novo cliente', new.name || ' · ' || notif_status_nome(new.status), new.id, notif_quem());
  elsif coalesce(new.status,'') is distinct from coalesce(old.status,'') then
    insert into notificacoes(tipo,titulo,texto,client_id,por) values ('status', new.name, notif_status_nome(old.status) || ' → ' || notif_status_nome(new.status), new.id, notif_quem());
  end if;
  return new;
end $$;
drop trigger if exists notif_clients on clients;
create trigger notif_clients after insert or update of status on clients for each row execute function notif_clients();
create or replace function notif_form() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notificacoes(tipo,titulo,texto,client_id,publico) values ('form','Formulário respondido', coalesce(nullif(new.dados->>'razão social',''), nullif(new.dados->>'nome',''), 'Nova resposta'), new.client_id, 'admin');
  return new;
exception when others then return new;
end $$;
drop trigger if exists notif_form on form_respostas;
create trigger notif_form after insert on form_respostas for each row execute function notif_form();
create or replace function notif_doc() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'concluido' and coalesce(old.status,'') <> 'concluido' and new.tipo = 'cliente' then
    insert into notificacoes(tipo,titulo,texto,client_id,publico,por) values ('contrato','Contrato assinado', coalesce(nullif(new.parte,''),'Contrato'), new.client_id, 'coord', notif_quem());
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists notif_doc on documentos;
create trigger notif_doc after update of status on documentos for each row execute function notif_doc();
create or replace function meu_perfil() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('email', lower(auth.jwt()->>'email'), 'nome', coalesce(t.nome,''), 'perms', coalesce(t.perms,'{}'))
  from team t where lower(t.email) = lower(auth.jwt()->>'email') $$;
grant execute on function meu_perfil() to authenticated;
create or replace function contratos_resumo() returns table(client_id uuid, situacao text) language sql stable security definer set search_path = public as $$
  select c.id, case when bool_or(d.status = 'concluido') then 'assinado' when count(d.id) > 0 then 'andamento' else 'sem' end
  from clients c left join documentos d on d.client_id = c.id and d.tipo = 'cliente'
  where has_perm('coordenacao') or has_perm('contratos') group by c.id $$;
grant execute on function contratos_resumo() to authenticated;


-- ===== 2L COMO CONTEÚDO PRÓPRIO, MAPA E AGENDA DE GRAVAÇÕES =====
alter table clients add column if not exists interno boolean not null default false;
alter table clients add column if not exists geo jsonb;
insert into clients (name, status, interno, plan)
select '2L DIGITAL HUB', 'ativo', true, 'Conteúdo próprio' where not exists (select 1 from clients where interno);
create table if not exists agenda_fontes (
  id uuid primary key default gen_random_uuid(), nome text not null, cor text not null default '#257de0',
  ical_url text not null default '', ordem int not null default 0);
alter table agenda_fontes enable row level security;
drop policy if exists "admin" on agenda_fontes;
create policy "admin" on agenda_fontes for all to authenticated using (has_perm('contratos')) with check (has_perm('contratos'));
insert into agenda_fontes (nome, cor, ordem)
select * from (values ('Jhow','#257de0',1),('João','#00b894',2),('Lucas','#f47230',3)) v(nome,cor,ordem) where not exists (select 1 from agenda_fontes);

-- inadimplente: o cliente fica "Em pausa" com a marca de inadimplência (só administrador e coordenação veem a palavra)
alter table clients add column if not exists inadimplente boolean not null default false;

-- gravação combinada com o cliente (data fixa ou frequência, dia preferido, observação, quem agenda, filmmaker)
alter table clients add column if not exists gravacao jsonb;

-- ===================== ÁREA DE TRÁFEGO (Etapa 0, 10/12/2026) =====================
-- Plano completo em "Agente AURIA\trafego\ARQUITETURA.md". Robôs gravam com a chave de servidor (ignora RLS).
-- Permissões: "trafego" (gestores) e "trafego_lider" (Head e Sênior). Coordenação e admin também veem.
create or replace function public.trafego_ve() returns boolean language sql stable security definer set search_path = public as $$
  select has_perm('trafego') or has_perm('trafego_lider') or has_perm('coordenacao') or is_admin()
$$;
create or replace function public.trafego_lider() returns boolean language sql stable security definer set search_path = public as $$
  select has_perm('trafego_lider') or is_admin()
$$;
revoke all on function public.trafego_ve() from anon;
revoke all on function public.trafego_lider() from anon;

create table public.trafego_cliente (
  client_id uuid primary key references public.clients(id) on delete cascade,
  gestor text, verba_meta numeric(12,2), verba_google numeric(12,2),
  pagamento_meta text, pagamento_google text,
  meta_custo_resultado numeric(12,2), meta_cpa numeric(12,2), meta_roas numeric(8,2),
  dia_revisao smallint check (dia_revisao between 1 and 7),
  pixel text, gtm text, ga text, obs text, hub_id uuid,
  atualizado_em timestamptz not null default now(), atualizado_por text);
create table public.trafego_contas (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  plataforma text not null check (plataforma in ('meta','google')),
  conta_id text not null, nome text, bm text, finalidade text not null default 'principal',
  situacao text, pagamento_modo text, saldo_prepago numeric(12,2), fatura_aberta numeric(12,2),
  ativa boolean not null default true, moeda text not null default 'BRL',
  hub_id uuid, atualizado_em timestamptz not null default now(), unique (plataforma, conta_id));
create table public.trafego_dia (
  conta uuid not null references public.trafego_contas(id) on delete cascade,
  dia date not null, campanha_id text not null default '', campanha text,
  gasto numeric(12,2) not null default 0, impressoes bigint not null default 0, cliques bigint not null default 0,
  resultados numeric(12,2) not null default 0, tipo_resultado text, acoes jsonb,
  atualizado_em timestamptz not null default now(), primary key (conta, dia, campanha_id));
create table public.trafego_hora (
  conta uuid not null references public.trafego_contas(id) on delete cascade,
  dia date not null, hora smallint not null check (hora between 0 and 23),
  gasto numeric(12,2) not null default 0, resultados numeric(12,2) not null default 0,
  primary key (conta, dia, hora));
create table public.trafego_verba (
  id uuid primary key default gen_random_uuid(),
  conta uuid references public.trafego_contas(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  tipo text not null check (tipo in ('deposito','conferencia','cobranca','falha','reembolso')),
  valor numeric(12,2), em timestamptz not null default now(),
  origem text not null default 'robo', externo_id text unique, detalhe jsonb, registrado_por text);
create table public.trafego_alertas (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  conta uuid references public.trafego_contas(id) on delete cascade,
  plataforma text, tipo text not null, nivel smallint not null default 3,
  titulo text not null, detalhe text, chave text not null,
  aberto_em timestamptz not null default now(), fechado_em timestamptz);
create unique index trafego_alertas_aberto on public.trafego_alertas (chave) where fechado_em is null;
create table public.trafego_sugestoes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  conta uuid references public.trafego_contas(id) on delete set null,
  origem text not null default 'monitor', acao text not null, motivo text, evidencia jsonb,
  risco text, criada_em timestamptz not null default now(), valida_ate timestamptz,
  decisao text check (decisao in ('aprovada','recusada')), decidido_por text, decidido_em timestamptz, util boolean);
create table public.trafego_alteracoes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  conta uuid references public.trafego_contas(id) on delete set null,
  quem text not null, quando timestamptz not null default now(),
  o_que text not null, por_que text, via text not null default 'manual');
create table public.trafego_execucoes (
  id uuid primary key default gen_random_uuid(),
  robo text not null, acao text, inicio timestamptz not null default now(), fim timestamptz,
  situacao text not null default 'rodando', itens_ok int default 0, itens_erro int default 0, erros jsonb, resumo text);
do $$ declare t text; begin
  foreach t in array array['trafego_cliente','trafego_contas','trafego_dia','trafego_hora','trafego_verba','trafego_alertas','trafego_sugestoes','trafego_alteracoes','trafego_execucoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy le on public.%I for select to authenticated using (public.trafego_ve())', t);
  end loop;
end $$;
create policy grava on public.trafego_cliente for all to authenticated using (has_perm('trafego') or public.trafego_lider()) with check (has_perm('trafego') or public.trafego_lider());
create policy lider on public.trafego_contas for update to authenticated using (public.trafego_lider()) with check (public.trafego_lider());
create policy conferencia on public.trafego_verba for insert to authenticated with check (public.trafego_ve() and origem = 'manual' and tipo = 'conferencia');
create policy decide on public.trafego_sugestoes for update to authenticated using (public.trafego_lider()) with check (public.trafego_lider());
create policy registra on public.trafego_alteracoes for insert to authenticated with check (public.trafego_lider());

-- Robôs de tráfego: chave interna no cofre (vault 'trafego_cron') e disparo pelo banco.
-- trafego_cron_ok(p): só a service_role usa (a função confere a chave). trafego_disparar(robo, acao): só o banco/agendador.
-- (criadas pela migração trafego_disparo_robos; ver o texto completo lá)
-- (migração trafego_sincronizar_ajustes) trafego_contas.numeros_em; trafego_verba aceita 'regularizado';
-- trafego_disparar(robo, acao, extra jsonb) — extra vai junto no corpo (ex.: {"desde":"2026-09-01"}).
-- Agendamentos (pg_cron, horário UTC):
--   trafego-meta-hora   '27 0-2,10-23 * * *'  → de hora em hora, 7h27 às 23h27 de Brasília
--   trafego-meta-contas '15 9 * * *'          → 6h15 de Brasília, confere contas novas/sem acesso
-- (migração trafego_resumo_cliente) Resumo de tráfego por cliente:
--   trafego_resumo_json(cliente, até, interno)  → uso interno (sem permissão para ninguém chamar direto)
--   trafego_ficha(cliente)  → ficha da AURIA; só quem vê tráfego (trafego_ve); até hoje, com contas e saldo
--   cliente_trafego(t)      → link do cliente (sem login, pelo link_token); só o resumo até ONTEM, sem saldo/contas
-- (migrações trafego_painel*) trafego_painel() → aba Tráfego: todos os clientes, hoje hora a hora, mês, saldo. Só quem vê tráfego.
-- (migrações trafego_demandas_base, trafego_processos_modelos, trafego_gerar_demandas*, trafego_equipe) Demandas do tráfego:
--   trafego_demandas (+ _hist), trafego_processos (modelos enxutos: ciclo do mês, semana, onboarding, offboarding)
--   ciclo/semana = uma demanda por pessoa com os clientes como itens de check; aparece só perto do prazo
--   trafego_gerar_demandas() + trafego_avisos_demandas() no cron 'trafego-demandas' (7h05 Brasília)
--   notificacoes.para + publico 'pessoa'/'trafego'; settings.data.trafego.demandas_desde = virada (começar do zero)

-- (migração whatsapp_conexoes, 14/12/2026) Conexão do WhatsApp Business das lojas (API oficial da Meta, coexistência):
--   whatsapp_conexoes: uma linha por loja (tipo 'loja', client_id) + uma linha tipo '2l' (checklist do lado da 2L)
--   passos jsonb {passo: {em, por}}; numero_final = só 4 dígitos; waba_id/phone_number_id/ultima_msg_em para o webhook
--   RLS: lê e marca passos = trafego_ve(); cria e tira loja = trafego_lider(). Tela: Tráfego › WhatsApp (trafego-whatsapp.js)

-- (migração cliente_artes_robo, 16/12/2026) Fim do "montar o planejamento": as artes entram sozinhas no link do cliente.
--   cliente_artes: foto das tarefas de arte do mês atual e do próximo, uma linha por tarefa e cliente, gravada pelo robô
--   (função clickup, acao "robo_artes", a cada 20 min das 7h às 22h). Só entra pronto, programado/agendado e concluído/postado;
--   drive = ids do Drive tirados dos comentários (carrossel: uma imagem por comentário, na ordem). Arte sem imagem não aparece.
--   cliente_mes passa a ler as artes daqui (substitui a versão acima). Status no site: status-clickup.js (regra única).
create table if not exists cliente_artes (
  task_id text not null, client_id uuid not null references clients(id) on delete cascade,
  mes text not null, nome text default '', status text default '', tipo text default '',
  prazo bigint, feito bigint, drive text[] not null default '{}', atualizado text default '', em timestamptz not null default now(),
  primary key (task_id, client_id));
alter table cliente_artes enable row level security;
create index if not exists cliente_artes_cli_mes on cliente_artes(client_id, mes);
drop policy if exists "equipe le" on cliente_artes;
create policy "equipe le" on cliente_artes for select to authenticated using (has_perm('planejamentos') or has_perm('postagens'));

create or replace function cliente_mes(t uuid) returns json
language sql stable security definer set search_path = public as $$
with c as (select id from clients where link_token = t and coalesce(status,'') not in ('inativo','encerrado')),
br as (select (now() at time zone 'America/Sao_Paulo')::date d),
ms as (select to_char(d,'YYYY-MM') m0, to_char(date_trunc('month', d) + interval '1 month','YYYY-MM') m1 from br)
select json_build_object(
  'hoje', (select d from br),
  'gravacoes', (select g.gravacoes from cliente_gravacoes g join c on g.client_id = c.id),
  'grav_em', (select g.em from cliente_gravacoes g join c on g.client_id = c.id),
  'folgas', (select s.data->'folgas' from settings s where s.id = 1),
  'artes_em', (select max(a.em) from cliente_artes a join c on a.client_id = c.id),
  'meses', (select json_agg(json_build_object(
      'mes', mm.m,
      'pub', exists(select 1 from plans p join c on p.client_id = c.id where p.month = mm.m and p.pub_html is not null),
      'artes', coalesce((select json_agg(json_build_object(
                  'url', 'https://lh3.googleusercontent.com/d/' || a.drive[1] || '=w1000',
                  'cards', (select json_agg('https://lh3.googleusercontent.com/d/' || x || '=w1000') from unnest(a.drive[2:]) x),
                  'nome', a.nome, 'status', a.status, 'tipo', a.tipo, 'prazo', a.prazo, 'feito', a.feito)
                order by coalesce(a.prazo, a.feito), a.nome)
                from cliente_artes a join c on a.client_id = c.id
                where a.mes = mm.m and cardinality(a.drive) > 0), '[]'::json)
    ) order by mm.m) from ms cross join lateral (values (ms.m0), (ms.m1)) mm(m))
) from c
$$;
revoke all on function cliente_mes(uuid) from public;
grant execute on function cliente_mes(uuid) to anon, authenticated;

-- dispara o robô (todos os clientes, ou um só para teste: select clickup_artes_disparar('<id do cliente>'))
-- a chave do agendador fica no Vault (trafego_cron); a chave publicável é pública (a mesma do config.js)
create or replace function clickup_artes_disparar(p_cliente uuid default null) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  return net.http_post(
    url := 'https://qzfonkzhhbifbjcxrzdb.supabase.co/functions/v1/clickup',
    body := jsonb_build_object('acao','robo_artes') || case when p_cliente is null then '{}'::jsonb else jsonb_build_object('cliente', p_cliente) end,
    headers := jsonb_build_object('Content-Type','application/json',
      'apikey', 'sb_publishable_VjzfC7pD5HSJd7eV4g6frg_IVoM7_Hr',
      'Authorization', 'Bearer sb_publishable_VjzfC7pD5HSJd7eV4g6frg_IVoM7_Hr',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'trafego_cron')),
    timeout_milliseconds := 150000);
end $$;
revoke all on function clickup_artes_disparar(uuid) from public, anon, authenticated;
-- agendamento (UTC): a cada 20 min das 10h à 1h = 7h às 22h de Brasília
-- select cron.schedule('clickup-artes','*/20 10-23,0-1 * * *','select public.clickup_artes_disparar()');

-- (migração cliente_link_upgrade_social_seller, 17/12/2026) Área do cliente: "Fazer upgrade" e aba "Tráfego pago" falam com a social seller.
--   cliente_link devolve wa_upgrade (WhatsApp da empresa da colaboradora com cargo "social seller", ativa, em Colaboradores) e nome_upgrade (primeiro nome).
--   Trocou a social seller na aba Colaboradores → o link passa a usar a nova sozinho. Sem ninguém lá, o link usa o WhatsApp de correções.
CREATE OR REPLACE FUNCTION public.cliente_link(t uuid)
 RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with ss as (select initcap(split_part(trim(k.nome), ' ', 1)) nome, regexp_replace(coalesce(k.dados->>'whats_empresa', ''), '\D', '', 'g') wa
              from colaboradores k
              where k.cargo ilike '%social seller%' and coalesce(k.status, 'ativo') = 'ativo' and coalesce(k.dados->>'whats_empresa', '') <> ''
              order by k.criado_em limit 1)
  select json_build_object(
    'nome', c.name,
    'wa', coalesce((select s.data->>'wa_correcoes' from settings s where s.id = 1), '554391282063'),
    'wa_trafego', (select g.whatsapp from trafego_cliente tc join trafego_gestor g on g.email = lower(tc.gestor) where tc.client_id = c.id and coalesce(g.whatsapp, '') <> ''),
    'gestor', (select split_part(tm.nome, ' ', 1) from trafego_cliente tc join team tm on lower(tm.email) = lower(tc.gestor) where tc.client_id = c.id),
    'wa_upgrade', (select case when length(ss.wa) between 10 and 11 then '55' || ss.wa else nullif(ss.wa, '') end from ss),
    'nome_upgrade', (select ss.nome from ss),
    'meses', coalesce((select json_agg(json_build_object('mes', p.month, 'html', p.pub_html, 'em', p.pub_em) order by p.month)
                       from plans p where p.client_id = c.id and p.month >= '2027-01' and p.pub_html is not null), '[]'::json))
  from clients c where c.link_token = t and coalesce(c.status,'') <> 'inativo'
$function$;

-- 18/12/2026 (migration cliente_resumo_contrato_cliente_assinou): na área do cliente, "contrato" só é 'assinado' quando concluído
-- (a 2L também assinou). Cliente já assinou e falta a 2L (status parte/so_parte) = 'cliente_assinou'. Cancelados não contam.
--   'contrato', (select case when bool_or(d.status = 'concluido') then 'assinado'
--                            when bool_or(d.status in ('parte','so_parte')) then 'cliente_assinou'
--                            when count(*) > 0 then 'andamento' else null end
--                from documentos d where d.client_id = c.id and d.tipo = 'cliente' and d.status <> 'cancelado'),
-- 18/12/2026 robô das artes (função clickup v25): a etiqueta do mês manda; só vale o mês da data se a data passar mais de
-- 15 dias do vencimento do pacote (vence dia 10 = dia 10 do mês seguinte; dia 20/30 = no próprio mês).

-- 18/12/2026 (migration identidade_aprovacao_cliente): a janela da nova identidade abre toda vez que o cliente entra até aprovar.
-- cliente_apresentacao ganhou aprovado_em e aprovado_hash (html_hash da versão aprovada). ident_pendente(a): html e cliente_ve,
-- ClickUp em "pronto para aprovação"/"aprovação cliente"/"alteração" (ou sem status) e esta versão não aprovada pelo cliente.
-- cliente_resumo.apresentacao = {em, pendente, aprovado}. cliente_aprova_identidade(t) (anon): grava a aprovação e avisa a coordenação.

-- (migração whatsapp_conversas, 23/12/2026) Conversas do WhatsApp das lojas, só leitura. Quem grava: função whatsapp-receptor.
--   whatsapp_contatos: um por cliente da loja (contato_hash = HMAC do telefone; telefone só mascarado; último anúncio de origem)
--   whatsapp_mensagens: texto já sem telefone/CPF/cartão/e-mail; msg_hash = HMAC do wamid (o wamid traz o telefone dentro)
--   RLS: lê = trafego_ve(); ninguém grava pela tela. Só service_role: whatsapp_receber(jsonb), whatsapp_conta_mudou,
--   whatsapp_segredos (Vault: whatsapp_app_secret, whatsapp_verify_token, whatsapp_hash_key), whatsapp_apagar_antigas.
--   Cron whatsapp-apagar-90-dias (todo dia 4h10 de Brasília): apaga mensagens com mais de 90 dias e contatos sem mensagem.

-- (migração whatsapp_conectar, 23/12/2026) Botão "Conectar WhatsApp": função whatsapp-conectar conclui a conexão.
--   whatsapp_conexoes ganhou conectado_em, conectado_por e historico_em (só a função grava).
--   Chave de cada loja só no Vault (whatsapp_token_<id>): whatsapp_token_salvar/ler, só service_role; some quando a loja sai da lista.

-- 28/12/2026 · migração cliente_semana: relatório semanal da área do cliente (#código/semana).
-- cliente_semana(t uuid) → json: últimos 7 dias até ontem e os 7 dias antes (gasto, leads, por dia e por plataforma).
-- Só leitura, security definer, anon/authenticated; devolve nulo para cliente sem conta de anúncio ou inativo.
-- 28/12/2026 · migração s11_link_encerrado_e_semana_trafego: cliente_link e cliente_trafego barram "inativo" e "encerrado" (S11);
-- cliente_semana passa a exigir clients.traffic = true e barra "inativo" e "encerrado".
-- 28/12/2026 · migrações cliente_retrospectiva, retro_gerar_fim_pelo_dado e cliente_retro_servico_so_com_dado:
-- tabela cliente_retrospectiva (retrato congelado de quem encerrou ou cancelou tráfego/conteúdo; equipe confere, aprova e pode desligar; sem prazo);
-- retro_gerar(p_client, p_tipo) para a equipe (clientes/coordenação/admin); cliente_retro(t) para o link: só aprovada e ligada,
-- encerramento só para encerrado, resumo de serviço só para quem segue sem aquele serviço e tem número guardado.
-- 28/12/2026 · migração cliente_offboarding: passo a passo de saída (cliente_offboarding.passos {passo:{em,por,...}};
-- RLS clientes/coordenação/admin) e offboarding_resumo(p_client): gravações depois da saída, retrospectiva aprovada,
-- demandas de offboarding do tráfego (feitas/total) e se a pasta do Drive está ligada. esteira-drive v17: acao "mover_cliente"
-- (Ativos <-> Inativos, perms clientes/coordenacao/acessos), que chama o script Drive 2L (acao mover_cliente no doPost).
-- 28/12/2026 · migração demandas_quem_ve_todas_as_equipes: team.equipe aceita "todas" (com coordena = true vê e coordena
-- todas as equipes na tela Demandas, sem ser administrador); demanda_coordena e demandas_equipe passaram a considerar isso.
-- 28/12/2026 · migração cliente_trafego_so_com_trafego: cliente_trafego passa a exigir clients.traffic = true
-- (cliente sem tráfego na ficha não vê a aba de leads, mesmo com conta de anúncio ligada).
