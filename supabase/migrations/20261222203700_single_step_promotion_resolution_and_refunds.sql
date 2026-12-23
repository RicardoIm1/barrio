-- Flujo de promociones: resolución conjunta y trazabilidad de reintegros.
alter table public.pagos_promocion
  add column if not exists reintegro_estado text not null default 'no_aplica',
  add column if not exists reintegro_fecha timestamptz,
  add column if not exists reintegro_por uuid references public.usuarios(id) on delete set null,
  add column if not exists reintegro_referencia text;

alter table public.pagos_promocion drop constraint if exists pagos_promocion_reintegro_estado_check;
alter table public.pagos_promocion add constraint pagos_promocion_reintegro_estado_check
  check (reintegro_estado = any (array['no_aplica'::text,'pendiente'::text,'realizado'::text]));

create or replace function public.admin_resolver_solicitud_promocion(p_solicitud_id uuid,p_decision text,p_observaciones text default null)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_s record; v_pago record; v_aviso record;
  v_inicio timestamptz := now(); v_fin timestamptz; v_promocion_id uuid;
  v_nota text := nullif(btrim(p_observaciones), '');
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo un administrador puede resolver solicitudes.' using errcode = '42501';
  end if;
  if p_decision not in ('autorizar','rechazar') then
    raise exception 'Decisión no válida.' using errcode = '22023';
  end if;
  if length(coalesce(v_nota,'')) > 1000 then
    raise exception 'Las observaciones no pueden superar 1000 caracteres.' using errcode = '22023';
  end if;

  select s.* into v_s from public.solicitudes_promocion s where s.id = p_solicitud_id for update;
  if not found or v_s.estado <> 'pago_reportado' then
    raise exception 'La solicitud no tiene un pago pendiente de revisión.' using errcode = '22023';
  end if;
  select pg.* into v_pago from public.pagos_promocion pg
  where pg.solicitud_id = p_solicitud_id and pg.estado = 'reportado'
  order by pg.fecha_reporte desc limit 1 for update;
  if not found then raise exception 'No se encontró un comprobante pendiente.' using errcode = '22023'; end if;

  select a.* into v_aviso from public.avisos a where a.id = v_s.aviso_id for update;
  if p_decision = 'autorizar' then
    if not found or v_aviso.status <> 'activo' then
      raise exception 'El aviso ya no está disponible o no está activo.' using errcode = '22023';
    end if;
    if exists (select 1 from public.promociones p where p.aviso_id = v_s.aviso_id
      and p.tipo = v_s.tipo and p.estado = 'activa' and p.fecha_fin > now()) then
      raise exception 'Ya existe una promoción vigente de este tipo para el aviso.' using errcode = '23505';
    end if;
    v_fin := v_inicio + make_interval(days => v_s.duracion_dias_snapshot);
    update public.pagos_promocion set estado='verificado',validado_por=v_uid,fecha_validacion=v_inicio,
      comprobante_retenido_hasta=v_inicio+interval '7 days',observaciones=v_nota,
      reintegro_estado='no_aplica',updated_at=now() where id=v_pago.id;
    if v_s.tipo='urgente' then update public.avisos set urgente=true where id=v_s.aviso_id;
    elsif v_s.tipo='destacado' then update public.avisos set destacado=true where id=v_s.aviso_id;
    else raise exception 'Tipo de promoción no reconocido.' using errcode = '22023'; end if;
    insert into public.promociones(solicitud_id,aviso_id,usuario_id,tipo,aviso_titulo_snapshot,duracion_dias,
      precio,moneda,flag_preexistente,conservar_al_vencer,estado,fecha_inicio,fecha_fin,activada_por)
    values(v_s.id,v_s.aviso_id,v_s.usuario_id,v_s.tipo,v_s.aviso_titulo_snapshot,v_s.duracion_dias_snapshot,
      v_s.precio_snapshot,v_s.moneda_snapshot,v_s.flag_preexistente,false,'activa',v_inicio,v_fin,v_uid)
    returning id into v_promocion_id;
    update public.solicitudes_promocion set estado='activa',revisada_por=v_uid,fecha_revision=v_inicio,
      observaciones_admin=v_nota,updated_at=now() where id=v_s.id;
    insert into public.historial_promociones(solicitud_id,promocion_id,pago_id,actor_id,evento,estado_anterior,estado_nuevo,detalle)
    values(v_s.id,v_promocion_id,v_pago.id,v_uid,'promocion_autorizada_y_activada','pago_reportado','activa',
      jsonb_build_object('fecha_inicio',v_inicio,'fecha_fin',v_fin,'tipo',v_s.tipo));
    return jsonb_build_object('decision','autorizar','estado','activa','promocion_id',v_promocion_id,'fecha_fin',v_fin);
  else
    update public.pagos_promocion set estado='rechazado',validado_por=v_uid,fecha_validacion=v_inicio,
      observaciones=v_nota,reintegro_estado='pendiente',reintegro_fecha=null,reintegro_por=null,
      reintegro_referencia=null,updated_at=now() where id=v_pago.id;
    update public.solicitudes_promocion set estado='rechazada',revisada_por=v_uid,fecha_revision=v_inicio,
      observaciones_admin=coalesce(v_nota,'Solicitud rechazada por el administrador.'),updated_at=now() where id=v_s.id;
    insert into public.historial_promociones(solicitud_id,pago_id,actor_id,evento,estado_anterior,estado_nuevo,detalle)
    values(v_s.id,v_pago.id,v_uid,'solicitud_rechazada','pago_reportado','rechazada',
      jsonb_build_object('observaciones',v_nota,'reintegro_requerido',true,'reintegro_estado','pendiente'));
    return jsonb_build_object('decision','rechazar','estado','rechazada','reintegro_requerido',true,'reintegro_estado','pendiente');
  end if;
end;
$function$;

create or replace function public.admin_registrar_reintegro_promocion(p_pago_id uuid,p_referencia text default null)
returns timestamptz language plpgsql security definer set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid()); v_pago record;
  v_referencia text := nullif(btrim(p_referencia), ''); v_fecha timestamptz := now();
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo un administrador puede registrar reintegros.' using errcode = '42501';
  end if;
  if length(coalesce(v_referencia,'')) > 160 then
    raise exception 'La referencia no puede superar 160 caracteres.' using errcode = '22023';
  end if;
  select p.* into v_pago from public.pagos_promocion p where p.id=p_pago_id for update;
  if not found or v_pago.estado<>'rechazado' or v_pago.reintegro_estado<>'pendiente' then
    raise exception 'Este pago no tiene un reintegro pendiente.' using errcode = '22023';
  end if;
  update public.pagos_promocion set reintegro_estado='realizado',reintegro_fecha=v_fecha,
    reintegro_por=v_uid,reintegro_referencia=v_referencia,updated_at=now() where id=p_pago_id;
  insert into public.historial_promociones(solicitud_id,pago_id,actor_id,evento,estado_anterior,estado_nuevo,detalle)
  values(v_pago.solicitud_id,p_pago_id,v_uid,'reintegro_registrado','pendiente','realizado',
    jsonb_build_object('fecha',v_fecha,'referencia',v_referencia));
  return v_fecha;
end;
$function$;

revoke all on function public.admin_resolver_solicitud_promocion(uuid,text,text) from public,anon,service_role;
grant execute on function public.admin_resolver_solicitud_promocion(uuid,text,text) to authenticated;
revoke all on function public.admin_registrar_reintegro_promocion(uuid,text) from public,anon,service_role;
grant execute on function public.admin_registrar_reintegro_promocion(uuid,text) to authenticated;
