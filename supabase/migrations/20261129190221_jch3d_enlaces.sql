-- JCH 3D · enlaces cortos de presentación (jch3d.vercel.app/<slug>)
-- Esquema privado `jch3d` (no expuesto por PostgREST) + un único punto de entrada
-- público `public.jch3d_rpc(p_op, p_args)` SECURITY DEFINER, igual que `jch_links_rpc`.
-- La clave de administrador se guarda con bcrypt; quien la conoce puede crear,
-- actualizar, listar y borrar enlaces. Leer un enlace por su slug es público.

-- Precondición: esta migración sólo crea; si algo ya existe, falla sin tocar nada.
do $pre$
begin
  if exists (select 1 from pg_namespace where nspname = 'jch3d') then
    raise exception 'jch3d ya existe: revisa antes de volver a aplicar';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'jch3d_rpc') then
    raise exception 'public.jch3d_rpc ya existe';
  end if;
  if not exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
                  where e.extname = 'pgcrypto' and n.nspname = 'extensions') then
    raise exception 'se esperaba pgcrypto en el esquema extensions';
  end if;
end
$pre$;

create schema jch3d;
revoke all on schema jch3d from public, anon, authenticated;

create table jch3d.config (
  clave          text primary key,
  valor          text not null,
  actualizado_en timestamptz not null default now()
);

create table jch3d.enlaces (
  slug           text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  titulo         text not null default '' check (char_length(titulo) <= 120),
  fecha          text not null default '' check (fecha = '' or fecha ~ '^\d{4}-\d{2}-\d{2}$'),
  venue          text not null check (venue in ('encanto', 'espejos')),
  presentacion   jsonb not null,
  imagen         text,
  vistas         integer not null default 0,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table jch3d.intentos (
  id        bigint generated always as identity primary key,
  ip        text not null,
  ok        boolean not null,
  creado_en timestamptz not null default now()
);
create index intentos_recientes on jch3d.intentos (creado_en desc) where ok = false;

alter table jch3d.config   enable row level security;
alter table jch3d.enlaces  enable row level security;
alter table jch3d.intentos enable row level security;
-- Sin policies a propósito: nadie lee ni escribe estas tablas directamente.
revoke all on all tables in schema jch3d from public, anon, authenticated;

create function public.jch3d_rpc(p_op text, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_hash      text;
  v_clave     text;
  v_slug      text;
  v_ip        text;
  v_fallos    integer;
  v_row       jch3d.enlaces%rowtype;
  v_pres      jsonb;
  v_img       text;
  v_nueva     text;
  v_creado    boolean;
  v_lista     jsonb;
  c_reservados constant text[] := array[
    'presentacion','assets','api','sw','index','editor','favicon','robots',
    'admin','login','static','public','media','img','js','css','sitemap'];
begin
  p_args  := coalesce(p_args, '{}'::jsonb);
  v_clave := coalesce(p_args ->> 'clave', '');
  v_slug  := lower(btrim(coalesce(p_args ->> 'slug', '')));

  select valor into v_hash from jch3d.config where clave = 'admin_hash';

  -- ── Operaciones públicas ────────────────────────────────────────────────
  if p_op = 'estado' then
    return jsonb_build_object('ok', true, 'clave_configurada', v_hash is not null);

  elsif p_op = 'obtener' then
    update jch3d.enlaces set vistas = vistas + 1 where slug = v_slug returning * into v_row;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_encontrado',
                                'mensaje', 'Este enlace no existe o fue eliminado.');
    end if;
    return jsonb_build_object('ok', true, 'slug', v_row.slug, 'titulo', v_row.titulo,
      'fecha', v_row.fecha, 'venue', v_row.venue, 'presentacion', v_row.presentacion,
      'tiene_imagen', v_row.imagen is not null, 'actualizado_en', v_row.actualizado_en);

  elsif p_op = 'imagen' then
    select * into v_row from jch3d.enlaces where slug = v_slug;
    if not found or v_row.imagen is null then
      return jsonb_build_object('ok', false, 'error', 'no_encontrado',
                                'mensaje', 'Este enlace no tiene imagen.');
    end if;
    return jsonb_build_object('ok', true, 'imagen', v_row.imagen,
                              'actualizado_en', v_row.actualizado_en);
  end if;

  if p_op not in ('guardar', 'listar', 'borrar', 'cambiar_clave') then
    return jsonb_build_object('ok', false, 'error', 'op_invalida',
                              'mensaje', 'Operación no válida.');
  end if;

  -- ── Operaciones de administrador: freno a fuerza bruta + clave ──────────
  begin
    v_ip := split_part(coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ''), ',', 1);
  exception when others then
    v_ip := '';
  end;
  v_ip := coalesce(nullif(btrim(v_ip), ''), 'desconocida');

  select count(*) into v_fallos from jch3d.intentos
   where ok = false and ip = v_ip and creado_en > now() - interval '15 minutes';
  if v_fallos >= 8 then
    return jsonb_build_object('ok', false, 'error', 'bloqueado',
      'mensaje', 'Demasiados intentos con clave incorrecta. Espera 15 minutos e inténtalo de nuevo.');
  end if;
  select count(*) into v_fallos from jch3d.intentos
   where ok = false and creado_en > now() - interval '1 hour';
  if v_fallos >= 80 then
    return jsonb_build_object('ok', false, 'error', 'bloqueado',
      'mensaje', 'Demasiados intentos fallidos. Espera una hora e inténtalo de nuevo.');
  end if;

  if v_clave = '' then
    return jsonb_build_object('ok', false, 'error', 'clave_requerida',
                              'mensaje', 'Escribe tu clave de administrador.');
  end if;

  if v_hash is null then
    -- Primera vez: la primera persona que comparte define la clave.
    if p_op <> 'guardar' then
      return jsonb_build_object('ok', false, 'error', 'clave_requerida',
        'mensaje', 'Todavía no hay clave. Créala al compartir tu primer enlace.');
    end if;
    if char_length(v_clave) < 6 or char_length(v_clave) > 72 then
      return jsonb_build_object('ok', false, 'error', 'clave_debil',
        'mensaje', 'La clave debe tener entre 6 y 72 caracteres.');
    end if;
    insert into jch3d.config (clave, valor)
    values ('admin_hash', extensions.crypt(v_clave, extensions.gen_salt('bf', 10)))
    on conflict (clave) do nothing;
    select valor into v_hash from jch3d.config where clave = 'admin_hash';
  end if;

  if char_length(v_clave) > 72 or extensions.crypt(v_clave, v_hash) <> v_hash then
    insert into jch3d.intentos (ip, ok) values (v_ip, false);
    return jsonb_build_object('ok', false, 'error', 'clave_incorrecta',
                              'mensaje', 'La clave no es correcta.');
  end if;
  delete from jch3d.intentos where creado_en < now() - interval '2 days';

  -- ── guardar ─────────────────────────────────────────────────────────────
  if p_op = 'guardar' then
    if v_slug !~ '^[a-z0-9][a-z0-9-]{1,59}$' or v_slug = any (c_reservados) then
      return jsonb_build_object('ok', false, 'error', 'slug_invalido',
        'mensaje', 'Usa de 2 a 60 letras minúsculas, números o guiones (sin espacios ni acentos).');
    end if;
    v_pres := p_args -> 'presentacion';
    if v_pres is null or jsonb_typeof(v_pres) <> 'object'
       or coalesce(v_pres ->> 'version', '') <> '1'
       or coalesce(v_pres ->> 'venue', '') not in ('encanto', 'espejos')
       or jsonb_typeof(v_pres -> 'layout') is distinct from 'object' then
      return jsonb_build_object('ok', false, 'error', 'presentacion_invalida',
                                'mensaje', 'El montaje no tiene un formato válido.');
    end if;
    v_img := nullif(p_args ->> 'imagen', '');
    if octet_length(v_pres::text) > 600000
       or (v_img is not null and (char_length(v_img) > 600000 or v_img !~ '^[A-Za-z0-9+/=]+$')) then
      return jsonb_build_object('ok', false, 'error', 'muy_grande',
        'mensaje', 'El montaje o la imagen superan el tamaño permitido.');
    end if;

    select * into v_row from jch3d.enlaces where slug = v_slug;
    v_creado := not found;
    if not v_creado and not coalesce((p_args ->> 'sobrescribir')::boolean, false) then
      return jsonb_build_object('ok', false, 'error', 'slug_ocupado',
        'mensaje', 'Ya existe un enlace con ese nombre.');
    end if;

    insert into jch3d.enlaces (slug, titulo, fecha, venue, presentacion, imagen)
    values (v_slug,
            left(coalesce(p_args ->> 'titulo', v_pres ->> 'title', ''), 120),
            case when coalesce(p_args ->> 'fecha', '') ~ '^\d{4}-\d{2}-\d{2}$'
                 then p_args ->> 'fecha' else '' end,
            v_pres ->> 'venue', v_pres, v_img)
    on conflict (slug) do update
       set titulo = excluded.titulo, fecha = excluded.fecha, venue = excluded.venue,
           presentacion = excluded.presentacion,
           imagen = coalesce(excluded.imagen, jch3d.enlaces.imagen),
           actualizado_en = now()
    returning * into v_row;

    return jsonb_build_object('ok', true, 'slug', v_row.slug, 'creado', v_creado,
                              'actualizado_en', v_row.actualizado_en);

  -- ── listar ──────────────────────────────────────────────────────────────
  elsif p_op = 'listar' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'slug', e.slug, 'titulo', e.titulo, 'fecha', e.fecha, 'venue', e.venue,
             'actualizado_en', e.actualizado_en, 'vistas', e.vistas,
             'tiene_imagen', e.imagen is not null) order by e.actualizado_en desc), '[]'::jsonb)
      into v_lista from jch3d.enlaces e;
    return jsonb_build_object('ok', true, 'enlaces', v_lista);

  -- ── borrar ──────────────────────────────────────────────────────────────
  elsif p_op = 'borrar' then
    delete from jch3d.enlaces where slug = v_slug;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'no_encontrado',
                                'mensaje', 'Ese enlace ya no existe.');
    end if;
    return jsonb_build_object('ok', true);

  -- ── cambiar_clave ───────────────────────────────────────────────────────
  else
    v_nueva := coalesce(p_args ->> 'nueva', '');
    if char_length(v_nueva) < 6 or char_length(v_nueva) > 72 then
      return jsonb_build_object('ok', false, 'error', 'clave_debil',
        'mensaje', 'La clave nueva debe tener entre 6 y 72 caracteres.');
    end if;
    update jch3d.config
       set valor = extensions.crypt(v_nueva, extensions.gen_salt('bf', 10)),
           actualizado_en = now()
     where clave = 'admin_hash';
    return jsonb_build_object('ok', true);
  end if;
end
$fn$;

revoke all on function public.jch3d_rpc(text, jsonb) from public;
grant execute on function public.jch3d_rpc(text, jsonb) to anon, authenticated;

-- Poscondiciones: lo creado existe, con RLS, y anon no puede tocar las tablas.
do $post$
begin
  if (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'jch3d' and c.relkind = 'r' and c.relrowsecurity) <> 3 then
    raise exception 'las tres tablas de jch3d deben tener RLS activo';
  end if;
  if has_table_privilege('anon', 'jch3d.enlaces', 'select')
     or has_table_privilege('anon', 'jch3d.config', 'select')
     or has_table_privilege('authenticated', 'jch3d.config', 'select')
     or has_schema_privilege('anon', 'jch3d', 'usage') then
    raise exception 'anon/authenticated no deben tener acceso directo a jch3d';
  end if;
  if not has_function_privilege('anon', 'public.jch3d_rpc(text, jsonb)', 'execute') then
    raise exception 'anon debe poder ejecutar jch3d_rpc';
  end if;
end
$post$;
