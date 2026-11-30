-- JCH 3D · enlaces: endurece `guardar` (SÓLO HACIA ADELANTE; no toca datos ni tablas).
-- Cambios respecto de 20261129190221_jch3d_enlaces.sql (create or replace de public.jch3d_rpc):
--  1. El contenido de `guardar` (nombre, montaje, imagen) se valida ANTES de crear la primera clave:
--     antes, una petición inválida de un anónimo ya fijaba la clave de administrador.
--  2. La imagen debe ser un JPEG real en base64 (empieza con /9j/) y pesar ≤ ~300 KB (410000 caracteres).
--     Nuevo código de error: imagen_invalida.
--  3. `sobrescribir` sólo acepta el JSON true (un valor no booleano causaba un error 500 con detalle interno).
-- Todo lo demás (bcrypt, freno de intentos, permisos, search_path vacío) queda idéntico.
-- Para aplicar: renombrar quitando "PENDIENTE_" y poner un timestamp posterior al de la migración original.

do $pre$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'jch3d_rpc' and p.prosecdef) then
    raise exception 'se esperaba public.jch3d_rpc (security definer) ya aplicada';
  end if;
  if to_regclass('jch3d.enlaces') is null or to_regclass('jch3d.config') is null or to_regclass('jch3d.intentos') is null then
    raise exception 'faltan las tablas del esquema jch3d';
  end if;
  if pg_get_functiondef('public.jch3d_rpc(text, jsonb)'::regprocedure) like '%imagen_invalida%' then
    raise exception 'esta migración ya fue aplicada';
  end if;
end
$pre$;

create or replace function public.jch3d_rpc(p_op text, p_args jsonb default '{}'::jsonb)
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

  -- ── guardar: validar el contenido ANTES de tocar la clave (una petición inválida no debe fijarla) ──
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
    -- 410000 caracteres base64 ≈ 300 KB (WhatsApp descarta tarjetas más pesadas).
    if octet_length(v_pres::text) > 600000 or (v_img is not null and char_length(v_img) > 410000) then
      return jsonb_build_object('ok', false, 'error', 'muy_grande',
        'mensaje', 'El montaje o la imagen superan el tamaño permitido.');
    end if;
    -- JPEG real: "/9j/" es el base64 de FF D8 FF.
    if v_img is not null and v_img !~ '^/9j/[A-Za-z0-9+/]*={0,2}$' then
      return jsonb_build_object('ok', false, 'error', 'imagen_invalida',
        'mensaje', 'La imagen de vista previa debe ser un JPEG válido.');
    end if;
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
    select * into v_row from jch3d.enlaces where slug = v_slug;
    v_creado := not found;
    if not v_creado and not coalesce((p_args -> 'sobrescribir') = 'true'::jsonb, false) then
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

do $post$
declare v_def text := pg_get_functiondef('public.jch3d_rpc(text, jsonb)'::regprocedure);
begin
  if v_def not like '%imagen_invalida%' or v_def not like '%/9j/%' then
    raise exception 'la función no quedó con la validación nueva';
  end if;
  if not coalesce((select p.prosecdef and 'search_path=""' = any (p.proconfig) from pg_proc p
           where p.oid = 'public.jch3d_rpc(text, jsonb)'::regprocedure), false) then
    raise exception 'jch3d_rpc debe seguir siendo security definer con search_path vacío';
  end if;
  if not has_function_privilege('anon', 'public.jch3d_rpc(text, jsonb)', 'execute')
     or has_schema_privilege('anon', 'jch3d', 'usage')
     or has_table_privilege('anon', 'jch3d.config', 'select')
     or has_table_privilege('anon', 'jch3d.enlaces', 'select') then
    raise exception 'permisos inesperados tras la migración';
  end if;
end
$post$;
