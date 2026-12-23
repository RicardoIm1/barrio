(() => {
  const $=s=>document.querySelector(s);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=v=>v?new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bahia_Banderas'}):'Pendiente';
  const status={
    solicitada:['Solicitada','wait'],en_revision:['En revisión','wait'],requiere_ajustes:['Requiere ajustes','bad'],
    autorizada:['Autorizada','good'],pago_reportado:['Pago y contenido por revisar','wait'],pago_rechazado:['Pago rechazado','bad'],
    activacion_pendiente:['Pendiente de activación','wait'],activa:['Activa','good'],vencida:['Vencida',''],
    rechazada:['Rechazada','bad'],cancelada:['Cancelada','']
  };
  let client,admin,solicitudes=[],pagos=[],promociones=[],usuarios=new Map(),urls=new Map(),avisos=new Map();

  function aviso(msg,error=false){const el=$('#promo-feedback');el.textContent=msg;el.classList.toggle('error',error);if(msg)setTimeout(()=>{if(el.textContent===msg)el.textContent='';},7000);}
  async function firmarComprobantes(){
    urls.clear();
    for(const p of pagos){
      if(!p.comprobante_path||p.comprobante_eliminado_at)continue;
      const {data,error}=await client.storage.from('comprobantes-promocion').createSignedUrl(p.comprobante_path,600);
      if(!error&&data?.signedUrl)urls.set(p.id,data.signedUrl);
    }
  }
  async function cargar(){
    const [s,p,m,u]=await Promise.all([
      client.from('solicitudes_promocion').select('*').order('created_at',{ascending:false}),
      client.from('pagos_promocion').select('*').order('created_at',{ascending:false}),
      client.from('promociones').select('*').order('created_at',{ascending:false}),
      client.from('usuarios').select('id,nombre,email')
    ]);
    for(const r of [s,p,m,u])if(r.error)throw r.error;
    solicitudes=s.data||[];pagos=p.data||[];promociones=m.data||[];
    usuarios=new Map((u.data||[]).map(x=>[x.id,x]));
    const ids=[...new Set(solicitudes.map(x=>x.aviso_id).filter(Boolean))];
    const a=ids.length?await client.from('avisos').select('id,titulo,contenido,categoria,status,imagen_url,video_url').in('id',ids):{data:[],error:null};
    if(a.error)throw a.error;
    avisos=new Map((a.data||[]).map(x=>[String(x.id),x]));
    await firmarComprobantes();
    render();
  }
  function userLabel(id){const u=usuarios.get(id);return u?(u.nombre||u.email||id):'Usuario';}
  function cardSolicitud(s){
    const st=status[s.estado]||[s.estado,''];
    const pago=pagos.find(p=>p.solicitud_id===s.id);
    const aviso=avisos.get(String(s.aviso_id||''));
    const pendiente=s.estado==='pago_reportado'&&pago?.estado==='reportado';
    const reintegroPendiente=pago?.reintegro_estado==='pendiente';
    const reintegroRealizado=pago?.reintegro_estado==='realizado';
    const note=s.observaciones_admin||'';
    const contenido=aviso?.contenido?'<div class="promo-observations"><strong>Contenido del aviso:</strong><p>'+esc(aviso.contenido)+'</p></div>':'';
    const comprobante=pago?(urls.has(pago.id)?'<a class="receipt-link" href="'+esc(urls.get(pago.id))+'" target="_blank" rel="noopener">Abrir comprobante de pago</a>':'<p class="promo-muted">Comprobante no disponible o eliminado.</p>'):'<p class="promo-muted">No hay comprobante asociado.</p>';
    const datosPago=pago?'<p><strong>Pago:</strong> $'+Number(pago.importe).toFixed(2)+' '+esc(pago.moneda)+' · '+esc(pago.metodo)+' · '+esc(pago.estado)+'</p><p><strong>Referencia:</strong> '+esc(pago.referencia||'No proporcionada')+' · <strong>Reportado:</strong> '+fmt(pago.fecha_reporte)+'</p>':'';
    let acciones='';
    if(pendiente){
      acciones='<label class="promo-admin-note-label">Observaciones para el usuario<textarea data-notes="'+esc(s.id)+'" maxlength="1000" placeholder="Motivo o indicaciones (obligatorio al rechazar)">'+esc(note)+'</textarea></label><div class="promo-admin-card-actions"><button data-resolve="autorizar" data-id="'+esc(s.id)+'">Autorizar y activar</button><button class="danger" data-resolve="rechazar" data-id="'+esc(s.id)+'">Rechazar solicitud</button></div>';
    }else if(reintegroPendiente){
      acciones='<div class="promo-observations"><strong>Reintegro pendiente</strong><p>La solicitud fue rechazada. Realiza la devolución por el medio de pago y después registra aquí la operación.</p></div><label class="promo-admin-note-label">Referencia del reintegro (opcional)<input type="text" data-refund-reference="'+esc(pago.id)+'" maxlength="160" placeholder="Folio de transferencia o referencia"></label><div class="promo-admin-card-actions"><button data-refund="'+esc(pago.id)+'">Registrar reintegro realizado</button></div>';
    }else if(reintegroRealizado){
      acciones='<p class="promo-state good">Reintegro registrado · '+fmt(pago.reintegro_fecha)+(pago.reintegro_referencia?' · '+esc(pago.reintegro_referencia):'')+'</p>';
    }else if(note){
      acciones='<div class="promo-observations"><strong>Observaciones:</strong><p>'+esc(note)+'</p></div>';
    }
    const pagoEstado=pago?.estado==='reportado'?' · Pago pendiente de revisión':pago?.estado==='verificado'?' · Pago verificado':pago?.estado==='rechazado'?' · Pago rechazado':'';
    return '<article class="promo-admin-card" data-id="'+esc(s.id)+'"><div class="promo-admin-card-top"><div><h3>'+esc(s.aviso_titulo_snapshot)+'</h3><p>'+esc(s.producto_nombre_snapshot)+' · '+esc(s.paquete_nombre_snapshot)+' · $'+Number(s.precio_snapshot).toFixed(2)+' MXN · '+Number(s.duracion_dias_snapshot)+' días</p><p>Propietario: '+esc(userLabel(s.usuario_id))+' · Categoría: '+esc(s.categoria_snapshot||'Sin categoría')+'</p><p>Solicitud: '+fmt(s.created_at)+pagoEstado+'</p></div><span class="promo-state '+st[1]+'">'+esc(st[0])+'</span></div>'+contenido+datosPago+comprobante+(note&&pendiente?'':'')+acciones+'</article>';
  }
  function cardActive(p){
    const st=status[p.estado]||[p.estado,''];
    const conservar=!!p.conservar_al_vencer;
    return '<article class="promo-admin-card" data-promo-id="'+esc(p.id)+'"><div class="promo-admin-card-top"><div><h3>'+esc(p.aviso_titulo_snapshot)+'</h3><p>'+esc(p.tipo.toUpperCase())+' · Inicio: '+fmt(p.fecha_inicio)+'</p><p>Vence: <strong>'+fmt(p.fecha_fin)+'</strong></p><p>Propietario: '+esc(userLabel(p.usuario_id))+'</p></div><span class="promo-state '+st[1]+'">'+esc(st[0])+'</span></div><label class="promo-preserve"><input type="checkbox" data-preserve="'+esc(p.id)+'" '+(conservar?'checked':'')+'> Conservar el distintivo al vencer</label><p>Si queda desmarcado, se retirará automáticamente al cumplirse el plazo.</p></article>';
  }
  function prepararAcordeones(){
    document.querySelectorAll('.promo-admin-card').forEach(card=>{
      if(card.querySelector('.admin-record'))return;
      const top=card.querySelector('.promo-admin-card-top');
      if(!top)return;
      const details=document.createElement('details');
      details.className='admin-record';
      const summary=document.createElement('summary');
      summary.className='admin-record-summary';
      const solicitud=solicitudes.find(x=>String(x.id)===String(card.dataset.id));
      const promo=promociones.find(x=>String(x.id)===String(card.dataset.promoId));
      const origen=solicitud||solicitudes.find(x=>x.id===promo?.solicitud_id);
      const avisoData=avisos.get(String(origen?.aviso_id||''));
      const thumb=document.createElement('div');
      thumb.className='admin-record-thumb';
      if(avisoData?.video_url&&window.ElBarrioUI?.videoThumbnailHTML){
        thumb.innerHTML=window.ElBarrioUI.videoThumbnailHTML(avisoData.video_url,avisoData.imagen_url,'Miniatura del aviso');
      }else if(avisoData?.imagen_url){
        const img=document.createElement('img');img.src=avisoData.imagen_url;img.alt='';img.loading='lazy';img.decoding='async';thumb.append(img);
      }else{thumb.textContent='EB';thumb.classList.add('is-placeholder');}
      const chevron=document.createElement('span');chevron.className='admin-record-chevron';chevron.setAttribute('aria-hidden','true');chevron.textContent='⌄';
      summary.append(thumb,top,chevron);
      const body=document.createElement('div');body.className='admin-record-body';
      while(card.firstChild)body.append(card.firstChild);
      details.append(summary,body);card.append(details);
    });
  }
  function render(){
    const porResolver=solicitudes.filter(s=>s.estado==='pago_reportado');
    const reintegros=pagos.filter(p=>p.reintegro_estado==='pendiente');
    const activas=promociones.filter(p=>p.estado==='activa');
    $('#count-review').textContent=porResolver.length;
    $('#count-refund').textContent=reintegros.length;
    $('#count-active').textContent=activas.length;
    const ordenadas=[...solicitudes].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    $('#admin-requests').innerHTML=ordenadas.length?ordenadas.map(cardSolicitud).join(''):'<p class="promo-admin-empty">No hay solicitudes registradas.</p>';
    $('#admin-active').innerHTML=activas.length?activas.map(cardActive).join(''):'<p class="promo-admin-empty">No hay promociones activas en este momento.</p>';
    prepararAcordeones();
  }
  async function resolver(id,decision){
    const note=document.querySelector('[data-notes="'+id+'"]')?.value.trim()||null;
    if(decision==='rechazar'&&!note)throw new Error('Escribe el motivo del rechazo para dejarlo registrado.');
    const {data,error}=await client.rpc('admin_resolver_solicitud_promocion',{p_solicitud_id:id,p_decision:decision,p_observaciones:note});
    if(error)throw error;
    aviso(decision==='autorizar'?'Promoción autorizada y activada. Vigencia hasta '+fmt(data?.fecha_fin)+'.':'Solicitud rechazada. El reintegro quedó pendiente de registrar.');
    await cargar();
  }
  async function registrarReintegro(id){
    const referencia=document.querySelector('[data-refund-reference="'+id+'"]')?.value.trim()||null;
    const {data,error}=await client.rpc('admin_registrar_reintegro_promocion',{p_pago_id:id,p_referencia:referencia});
    if(error)throw error;
    aviso('Reintegro registrado el '+fmt(data)+'.');
    await cargar();
  }
  async function conservar(id,value){
    const {error}=await client.rpc('admin_configurar_retiro_promocion',{p_promocion_id:id,p_conservar:value});
    if(error)throw error;
    aviso(value?'El distintivo se conservará al vencer.':'El distintivo se retirará automáticamente al vencer.');
    await cargar();
  }
  async function init(){
    if(typeof window.cargarHeaderCompartido==='function')await window.cargarHeaderCompartido();
    client=await obtenerSupabaseClient();
    admin=await Auth.requireAuth();
    if(!admin){window.location.href='/login.html?redirect='+encodeURIComponent('/promociones-admin.html');return;}
    if(admin.rol!=='admin'){document.querySelector('main').innerHTML='<section class="promo-panel"><h1>Acceso restringido</h1><p>Esta sección está disponible únicamente para administradores.</p><a href="/index.html">Volver al inicio</a></section>';return;}
    await cargar();
  }
  document.addEventListener('click',async e=>{
    try{
      const r=e.target.closest('[data-resolve]');
      if(r){r.disabled=true;await resolver(r.dataset.id,r.dataset.resolve);return;}
      const refund=e.target.closest('[data-refund]');
      if(refund){refund.disabled=true;await registrarReintegro(refund.dataset.refund);return;}
      if(e.target.id==='admin-refresh')await cargar();
    }catch(error){console.error(error);aviso(error.message||'No se pudo completar la operación.',true);}
  });
  document.addEventListener('change',async e=>{
    const c=e.target.closest('[data-preserve]');
    if(!c)return;
    c.disabled=true;
    try{await conservar(c.dataset.preserve,c.checked);}
    catch(error){aviso(error.message||'No se pudo actualizar la opción.',true);c.checked=!c.checked;c.disabled=false;}
  });
  init().catch(error=>{console.error(error);aviso(error.message||'No se pudo cargar el panel.',true);});
})();