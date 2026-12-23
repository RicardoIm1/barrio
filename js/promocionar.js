(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fecha = value => value ? new Date(value).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bahia_Banderas'}) : 'Pendiente';
  const estados = {
    solicitada:['Solicitud recibida','wait'], en_revision:['En revisión','wait'],
    requiere_ajustes:['Requiere ajustes','bad'], autorizada:['Autorizada · puedes pagar','good'],
    pago_reportado:['Comprobante recibido','wait'], pago_rechazado:['Pago no validado · puedes reenviar','bad'],
    pago_verificado:['Pago verificado','good'], activacion_pendiente:['Pendiente de activación','wait'],
    activa:['Promoción activa','good'], vencida:['Promoción vencida',''], rechazada:['Solicitud rechazada','bad'], cancelada:['Cancelada','']
  };
  let client, usuario, avisos=[], avisosDeSolicitudes=[], productos=[], paquetes=[], solicitudes=[], pagos=[], promociones=[];

  function feedback(message, error=false){
    const node=$('#promo-feedback'); node.textContent=message; node.classList.toggle('error',error);
    if(message) setTimeout(()=>{if(node.textContent===message)node.textContent='';},6500);
  }

  async function cargarAvisos(){
    const {data,error}=await client.from('avisos').select('id,titulo,categoria,imagen_url,video_url,urgente,destacado,status,created_at')
      .eq('created_by',usuario.id).eq('status','activo').order('created_at',{ascending:false});
    if(error) throw error;
    avisos=data||[];
    $('#promo-aviso').value='';
    renderCarruselAvisos();
    actualizarMetaAviso();
  }

  function renderCarruselAvisos(){
    const root=$('#promo-aviso-carousel');
    if(!avisos.length){
      root.innerHTML='<p class="promo-muted">No tienes publicaciones activas para impulsar.</p>';
      return;
    }
    root.innerHTML=avisos.map(aviso=>{
      const titulo=escapeHTML(aviso.titulo||'Publicación sin título');
      const categoria=escapeHTML(aviso.categoria||'Sin categoría');
      const thumb=aviso.video_url&&window.ElBarrioUI?.videoThumbnailHTML
        ? window.ElBarrioUI.videoThumbnailHTML(aviso.video_url,aviso.imagen_url,'Miniatura de '+(aviso.titulo||'la publicación'))
        : aviso.imagen_url
          ? '<img src="'+escapeHTML(aviso.imagen_url)+'" alt="" loading="lazy" decoding="async">'
          : '<span class="promo-aviso-no-image"><span>EL BARRIO</span><strong>Sin fotografía</strong></span>';
      return '<button type="button" class="promo-aviso-card" data-aviso-id="'+escapeHTML(aviso.id)+'" aria-pressed="false">'+
        '<span class="promo-aviso-image">'+thumb+'</span>'+
        '<span class="promo-aviso-copy"><small>'+categoria+'</small><strong>'+titulo+'</strong><em>Seleccionar publicación</em></span>'+
      '</button>';
    }).join('');
  }

  function seleccionarAviso(id){
    const aviso=avisos.find(a=>String(a.id)===String(id));
    if(!aviso)return;
    $('#promo-aviso').value=aviso.id;
    document.querySelectorAll('[data-aviso-id]').forEach(card=>{
      const selected=String(card.dataset.avisoId)===String(aviso.id);
      card.classList.toggle('is-selected',selected);
      card.setAttribute('aria-pressed',String(selected));
      const hint=card.querySelector('.promo-aviso-copy em');
      if(hint)hint.textContent=selected?'Publicación seleccionada':'Seleccionar publicación';
    });
    renderCatalogo();
    actualizarMetaAviso();
  }

  function actualizarMetaAviso(){
    const aviso=avisos.find(a=>a.id===$('#promo-aviso').value);
    $('#promo-aviso-meta').textContent=aviso
      ? 'Categoría: '+(aviso.categoria||'Sin categoría')+' · Los distintivos promocionales no modifican esta clasificación.'
      : 'Selecciona un aviso para consultar las opciones disponibles.';
    document.querySelectorAll('[data-promo-type]').forEach(btn=>btn.disabled=!aviso);
  }

  async function cargarCatalogo(){
    const [p,b]=await Promise.all([
      client.from('productos_promocion').select('tipo,nombre,descripcion').eq('activo',true),
      client.from('paquetes_promocion').select('id,codigo,tipo,nombre,duracion_dias,precio,moneda').eq('activo',true)
    ]);
    if(p.error)throw p.error;if(b.error)throw b.error;
    productos=p.data||[];paquetes=b.data||[];
    renderCatalogo();
  }

  function renderCatalogo(){
    const root=$('#promo-products');
    const orden=['urgente','destacado'];
    const clases={urgente:['promo-product-urgent','U','Prioridad'],destacado:['promo-product-featured','D','Visibilidad']};
    const avisoSeleccionado=avisos.find(a=>String(a.id)===String($('#promo-aviso').value));
    const fondo=avisoSeleccionado?.imagen_url
      ? '<div class="promo-product-backdrop" aria-hidden="true"><img src="'+escapeHTML(avisoSeleccionado.imagen_url)+'" alt="" loading="lazy" decoding="async"></div>'
      : '';
    root.innerHTML=orden.map(tipo=>{
      const producto=productos.find(x=>x.tipo===tipo);
      const paquete=paquetes.find(x=>x.tipo===tipo);
      if(!producto||!paquete)return '';
      const estilo=clases[tipo];
      return '<article class="promo-product '+estilo[0]+(fondo?' has-aviso-bg':'')+'">'+fondo+
        '<div class="promo-product-top"><span class="promo-product-mark">'+estilo[1]+'</span><span class="promo-product-tag">'+estilo[2]+'</span></div>'+
        '<h2>'+escapeHTML(producto.nombre)+'</h2><p>'+escapeHTML(producto.descripcion||'Promoción independiente para tu aviso.')+'</p>'+
        '<div class="promo-price">
  }

  async function cargarSolicitudes(){
    const s=await client.from('solicitudes_promocion').select('*').eq('usuario_id',usuario.id).order('created_at',{ascending:false});
    if(s.error)throw s.error;
    solicitudes=s.data||[];
    const ids=solicitudes.map(x=>x.id);
    if(!ids.length){pagos=[];promociones=[];avisosDeSolicitudes=[];renderSolicitudes();return;}
    const avisoIds=[...new Set(solicitudes.map(x=>x.aviso_id).filter(Boolean))];
    const [p,m,a]=await Promise.all([
      client.from('pagos_promocion').select('*').in('solicitud_id',ids).order('created_at',{ascending:false}),
      client.from('promociones').select('*').in('solicitud_id',ids),
      avisoIds.length?client.from('avisos').select('id,imagen_url,video_url').in('id',avisoIds):Promise.resolve({data:[],error:null})
    ]);
    if(p.error)throw p.error;if(m.error)throw m.error;if(a.error)throw a.error;
    pagos=p.data||[];promociones=m.data||[];avisosDeSolicitudes=a.data||[];
    renderSolicitudes();
  }

  function renderSolicitud(s,index){
    const st=estados[s.estado]||[s.estado,''];
    const pago=pagos.find(p=>p.solicitud_id===s.id);
    const promo=promociones.find(p=>p.solicitud_id===s.id);
    const reciente=index===0;
    let extra='';
    if(s.observaciones_admin)extra+='<div class="promo-observations"><strong>Mensaje de El Barrio:</strong><br>'+escapeHTML(s.observaciones_admin)+'</div>';
    if(s.estado==='autorizada'||s.estado==='pago_rechazado'){
      extra+='<form class="promo-payment-form" data-payment-form="'+escapeHTML(s.id)+'">'+
        '<div><label>Método de pago</label><select name="metodo" required><option value="transferencia">Transferencia</option><option value="deposito">Depósito</option></select></div>'+
        '<div><label>Referencia (opcional)</label><input name="referencia" maxlength="120" placeholder="Folio o referencia"></div>'+
        '<div class="full"><label>Comprobante de pago · imagen JPG, PNG o WebP, máximo 5 MB</label><input name="comprobante" type="file" accept="image/jpeg,image/png,image/webp" required></div>'+
        '<button class="promo-button" type="submit">Enviar comprobante</button></form>';
    }else if(s.estado==='pago_reportado'){
      extra+='<p class="promo-muted">Tu comprobante está pendiente de validación.</p>';
    }
    if(promo){
      if(promo.estado==='activacion_pendiente')extra+='<p class="promo-muted">El pago fue verificado. La promoción se activará después de la revisión final del administrador.</p>';
      if(promo.estado==='activa'){
        const inicio=promo.fecha_inicio?fecha(promo.fecha_inicio):'Pendiente de registro';
        const fin=promo.fecha_fin?fecha(promo.fecha_fin):'Pendiente';
        const finMs=promo.fecha_fin?Date.parse(promo.fecha_fin):NaN;
        const cuenta=Number.isFinite(finMs)?'<div class="promo-countdown" data-countdown="'+finMs+'"><span class="promo-countdown-label">Tiempo restante</span><strong>Calculando…</strong></div>':'';
        extra+='<section class="promo-validity-ticket">'+
          '<div class="promo-validity-top"><span class="promo-validity-kicker">VIGENCIA DE TU PROMOCIÓN</span><span class="promo-validity-active">● ACTIVA</span></div>'+
          '<div class="promo-validity-dates"><div><small>INICIO</small><strong>'+inicio+'</strong></div><div><small>VENCE</small><strong>'+fin+'</strong></div></div>'+
          cuenta+
          '<p class="promo-validity-foot">La promoción se mantiene visible hasta la fecha y hora de vencimiento.</p>'+
          '</section>';
      }
      if(promo.estado==='vencida')extra+='<div class="promo-expired-note"><strong>Promoción vencida</strong><span>Terminó el '+fecha(promo.fecha_fin)+'.</span></div>';
    }
    const titulo=escapeHTML(s.aviso_titulo_snapshot||'Publicación sin título disponible');
    const aviso=avisosDeSolicitudes.find(a=>a.id===s.aviso_id);
    const miniatura=aviso?.video_url&&window.ElBarrioUI?.videoThumbnailHTML
      ? window.ElBarrioUI.videoThumbnailHTML(aviso.video_url,aviso.imagen_url,'Miniatura de '+(s.aviso_titulo_snapshot||'la publicación'))
      : aviso?.imagen_url
        ? '<img class="promo-post-thumb" src="'+escapeHTML(aviso.imagen_url)+'" alt="Miniatura de '+titulo+'" loading="lazy" decoding="async">'
        : '';
    const vista=miniatura?'<div class="promo-post-preview">'+miniatura+'</div>':'';
    const resumen='<div class="promo-request-head"><div class="promo-request-identity">'+vista+'<div class="promo-request-title"><span class="promo-post-label">PUBLICACIÓN PROMOCIONADA</span><h3>'+titulo+'</h3><p class="promo-request-meta">'+escapeHTML(s.producto_nombre_snapshot)+' · '+escapeHTML(s.paquete_nombre_snapshot)+' · '+Number(s.precio_snapshot).toFixed(2)+' MXN<br>Solicitud: '+fecha(s.created_at)+'</p></div></div><span class="promo-state '+st[1]+'">'+escapeHTML(st[0])+'</span></div>';
    if(reciente){
      return '<article class="promo-request promo-request-featured">'+
        '<div class="promo-latest-ribbon">SOLICITUD MÁS RECIENTE</div>'+resumen+extra+'</article>';
    }
    return '<details class="promo-request-archive">'+
      '<summary><span class="promo-archive-title"><small>PUBLICACIÓN</small><strong>'+titulo+'</strong><em>'+escapeHTML(s.producto_nombre_snapshot)+' · '+fecha(s.created_at)+'</em></span><span class="promo-state '+st[1]+'">'+escapeHTML(st[0])+'</span></summary>'+
      '<article class="promo-request promo-request-detail">'+resumen+extra+'</article></details>';
  }

  function actualizarContadores(){
    document.querySelectorAll('[data-countdown]').forEach(node=>{
      const fin=Number(node.dataset.countdown);
      const restante=fin-Date.now();
      const salida=node.querySelector('strong');
      if(!salida)return;
      if(!Number.isFinite(fin)){salida.textContent='Fecha no disponible';return;}
      if(restante<=0){salida.textContent='Vigencia concluida';node.classList.add('is-expired');return;}
      const minutos=Math.floor(restante/60000);
      const dias=Math.floor(minutos/1440);
      const horas=Math.floor((minutos%1440)/60);
      const mins=minutos%60;
      salida.textContent=(dias?dias+' d · ':'')+horas+' h · '+mins+' min';
    });
  }

  function renderSolicitudes(){
    const root=$('#promo-mis-solicitudes');
    if(!solicitudes.length){root.innerHTML='<p class="promo-muted">Todavía no tienes solicitudes de promoción.</p>';return;}
    root.innerHTML=solicitudes.map((s,index)=>renderSolicitud(s,index)).join('');
    actualizarContadores();
  }

  async function crearSolicitud(tipo){
    const avisoId=$('#promo-aviso').value;
    if(!avisoId){feedback('Selecciona primero uno de tus avisos.',true);return;}
    const paquete=paquetes.find(p=>p.tipo===tipo);
    if(!paquete){feedback('El paquete no está disponible.',true);return;}
    const btn=document.querySelector('[data-promo-type="'+tipo+'"]');
    btn.disabled=true;btn.textContent='Enviando…';
    try{
      const {error}=await client.rpc('crear_solicitud_promocion',{
        p_aviso_id:avisoId,p_tipo:tipo,p_paquete_id:paquete.id,p_nota_usuario:null
      });
      if(error)throw error;
      feedback('Solicitud enviada. Espera la revisión antes de realizar el pago.');
      await cargarSolicitudes();
    }catch(error){feedback(error.message||'No se pudo enviar la solicitud.',true);}
    finally{btn.textContent=tipo==='urgente'?'Solicitar Urgente':'Solicitar Destacado';actualizarMetaAviso();}
  }

  async function reportarPago(form){
    const solicitudId=form.dataset.paymentForm;
    const file=form.querySelector('[name="comprobante"]').files[0];
    const metodo=form.querySelector('[name="metodo"]').value;
    const referencia=form.querySelector('[name="referencia"]').value;
    if(!file){feedback('Selecciona la imagen del comprobante.',true);return;}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
      feedback('El comprobante debe ser JPG, PNG o WebP y no superar 5 MB.',true);return;
    }
    const submit=form.querySelector('button[type="submit"]');submit.disabled=true;submit.textContent='Subiendo…';
    try{
      const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
      const path=usuario.id+'/'+solicitudId+'/'+crypto.randomUUID()+'.'+ext;
      const upload=await client.storage.from('comprobantes-promocion').upload(path,file,{contentType:file.type,upsert:false});
      if(upload.error)throw upload.error;
      const reporte=await client.rpc('reportar_pago_promocion',{
        p_solicitud_id:solicitudId,p_metodo:metodo,p_referencia:referencia||null,p_comprobante_path:path
      });
      if(reporte.error){
        // Si la RPC rechaza el reporte, evita dejar un archivo huérfano en Storage.
        const cleanup=await client.storage.from('comprobantes-promocion').remove([path]);
        if(cleanup.error)console.warn('No se pudo retirar el comprobante sin registro:',cleanup.error);
        throw reporte.error;
      }
      feedback('Comprobante enviado. El pago queda pendiente de validación.');
      await cargarSolicitudes();
    }catch(error){feedback(error.message||'No se pudo reportar el pago.',true);submit.disabled=false;submit.textContent='Enviar comprobante';}
  }

  async function iniciar(){
    if (typeof window.cargarHeaderCompartido === 'function') await window.cargarHeaderCompartido();
    client=await obtenerSupabaseClient();
    usuario=await Auth.requireAuth();
    if(!usuario){window.location.href='/login.html?redirect='+encodeURIComponent('/promocionar.html');return;}
    await Promise.all([cargarAvisos(),cargarCatalogo()]);
    actualizarMetaAviso();
    await cargarSolicitudes();
  }

  document.addEventListener('click',e=>{
    const avisoCard=e.target.closest('[data-aviso-id]');
    if(avisoCard)seleccionarAviso(avisoCard.dataset.avisoId);
    const scrollBtn=e.target.closest('[data-aviso-scroll]');
    if(scrollBtn){
      const rail=$('#promo-aviso-carousel');
      const direction=Number(scrollBtn.dataset.avisoScroll)||1;
      rail.scrollBy({left:direction*Math.max(rail.clientWidth*.78,240),behavior:'smooth'});
    }
    const btn=e.target.closest('[data-promo-type]');
    if(btn)crearSolicitud(btn.dataset.promoType);
    if(e.target.id==='promo-refresh')cargarSolicitudes().catch(err=>feedback(err.message,true));
  });
  document.addEventListener('submit',e=>{
    const form=e.target.closest('[data-payment-form]');
    if(form){e.preventDefault();reportarPago(form);}
  });
  setInterval(actualizarContadores,60000);
  iniciar().catch(error=>{console.error(error);feedback(error.message||'No se pudo cargar el módulo.',true);});
})();+Number(paquete.precio).toFixed(2)+' <small>'+escapeHTML(paquete.moneda)+'</small></div>'+
        '<p class="promo-duration">'+Number(paquete.duracion_dias)+' días de vigencia</p>'+
        '<button type="button" class="promo-button" data-promo-type="'+tipo+'">Solicitar '+escapeHTML(producto.nombre)+'</button></article>';
    }).join('')||'<p class="promo-muted">No hay productos de promoción disponibles por el momento.</p>';
    actualizarMetaAviso();
  }

  async function cargarSolicitudes(){
    const s=await client.from('solicitudes_promocion').select('*').eq('usuario_id',usuario.id).order('created_at',{ascending:false});
    if(s.error)throw s.error;
    solicitudes=s.data||[];
    const ids=solicitudes.map(x=>x.id);
    if(!ids.length){pagos=[];promociones=[];avisosDeSolicitudes=[];renderSolicitudes();return;}
    const avisoIds=[...new Set(solicitudes.map(x=>x.aviso_id).filter(Boolean))];
    const [p,m,a]=await Promise.all([
      client.from('pagos_promocion').select('*').in('solicitud_id',ids).order('created_at',{ascending:false}),
      client.from('promociones').select('*').in('solicitud_id',ids),
      avisoIds.length?client.from('avisos').select('id,imagen_url,video_url').in('id',avisoIds):Promise.resolve({data:[],error:null})
    ]);
    if(p.error)throw p.error;if(m.error)throw m.error;if(a.error)throw a.error;
    pagos=p.data||[];promociones=m.data||[];avisosDeSolicitudes=a.data||[];
    renderSolicitudes();
  }

  function renderSolicitud(s,index){
    const st=estados[s.estado]||[s.estado,''];
    const pago=pagos.find(p=>p.solicitud_id===s.id);
    const promo=promociones.find(p=>p.solicitud_id===s.id);
    const reciente=index===0;
    let extra='';
    if(s.observaciones_admin)extra+='<div class="promo-observations"><strong>Mensaje de El Barrio:</strong><br>'+escapeHTML(s.observaciones_admin)+'</div>';
    if(s.estado==='autorizada'||s.estado==='pago_rechazado'){
      extra+='<form class="promo-payment-form" data-payment-form="'+escapeHTML(s.id)+'">'+
        '<div><label>Método de pago</label><select name="metodo" required><option value="transferencia">Transferencia</option><option value="deposito">Depósito</option></select></div>'+
        '<div><label>Referencia (opcional)</label><input name="referencia" maxlength="120" placeholder="Folio o referencia"></div>'+
        '<div class="full"><label>Comprobante de pago · imagen JPG, PNG o WebP, máximo 5 MB</label><input name="comprobante" type="file" accept="image/jpeg,image/png,image/webp" required></div>'+
        '<button class="promo-button" type="submit">Enviar comprobante</button></form>';
    }else if(s.estado==='pago_reportado'){
      extra+='<p class="promo-muted">Tu comprobante está pendiente de validación.</p>';
    }
    if(promo){
      if(promo.estado==='activacion_pendiente')extra+='<p class="promo-muted">El pago fue verificado. La promoción se activará después de la revisión final del administrador.</p>';
      if(promo.estado==='activa'){
        const inicio=promo.fecha_inicio?fecha(promo.fecha_inicio):'Pendiente de registro';
        const fin=promo.fecha_fin?fecha(promo.fecha_fin):'Pendiente';
        const finMs=promo.fecha_fin?Date.parse(promo.fecha_fin):NaN;
        const cuenta=Number.isFinite(finMs)?'<div class="promo-countdown" data-countdown="'+finMs+'"><span class="promo-countdown-label">Tiempo restante</span><strong>Calculando…</strong></div>':'';
        extra+='<section class="promo-validity-ticket">'+
          '<div class="promo-validity-top"><span class="promo-validity-kicker">VIGENCIA DE TU PROMOCIÓN</span><span class="promo-validity-active">● ACTIVA</span></div>'+
          '<div class="promo-validity-dates"><div><small>INICIO</small><strong>'+inicio+'</strong></div><div><small>VENCE</small><strong>'+fin+'</strong></div></div>'+
          cuenta+
          '<p class="promo-validity-foot">La promoción se mantiene visible hasta la fecha y hora de vencimiento.</p>'+
          '</section>';
      }
      if(promo.estado==='vencida')extra+='<div class="promo-expired-note"><strong>Promoción vencida</strong><span>Terminó el '+fecha(promo.fecha_fin)+'.</span></div>';
    }
    const titulo=escapeHTML(s.aviso_titulo_snapshot||'Publicación sin título disponible');
    const aviso=avisosDeSolicitudes.find(a=>a.id===s.aviso_id);
    const miniatura=aviso?.video_url&&window.ElBarrioUI?.videoThumbnailHTML
      ? window.ElBarrioUI.videoThumbnailHTML(aviso.video_url,aviso.imagen_url,'Miniatura de '+(s.aviso_titulo_snapshot||'la publicación'))
      : aviso?.imagen_url
        ? '<img class="promo-post-thumb" src="'+escapeHTML(aviso.imagen_url)+'" alt="Miniatura de '+titulo+'" loading="lazy" decoding="async">'
        : '';
    const vista=miniatura?'<div class="promo-post-preview">'+miniatura+'</div>':'';
    const resumen='<div class="promo-request-head"><div class="promo-request-identity">'+vista+'<div class="promo-request-title"><span class="promo-post-label">PUBLICACIÓN PROMOCIONADA</span><h3>'+titulo+'</h3><p class="promo-request-meta">'+escapeHTML(s.producto_nombre_snapshot)+' · '+escapeHTML(s.paquete_nombre_snapshot)+' · '+Number(s.precio_snapshot).toFixed(2)+' MXN<br>Solicitud: '+fecha(s.created_at)+'</p></div></div><span class="promo-state '+st[1]+'">'+escapeHTML(st[0])+'</span></div>';
    if(reciente){
      return '<article class="promo-request promo-request-featured">'+
        '<div class="promo-latest-ribbon">SOLICITUD MÁS RECIENTE</div>'+resumen+extra+'</article>';
    }
    return '<details class="promo-request-archive">'+
      '<summary><span class="promo-archive-title"><small>PUBLICACIÓN</small><strong>'+titulo+'</strong><em>'+escapeHTML(s.producto_nombre_snapshot)+' · '+fecha(s.created_at)+'</em></span><span class="promo-state '+st[1]+'">'+escapeHTML(st[0])+'</span></summary>'+
      '<article class="promo-request promo-request-detail">'+resumen+extra+'</article></details>';
  }

  function actualizarContadores(){
    document.querySelectorAll('[data-countdown]').forEach(node=>{
      const fin=Number(node.dataset.countdown);
      const restante=fin-Date.now();
      const salida=node.querySelector('strong');
      if(!salida)return;
      if(!Number.isFinite(fin)){salida.textContent='Fecha no disponible';return;}
      if(restante<=0){salida.textContent='Vigencia concluida';node.classList.add('is-expired');return;}
      const minutos=Math.floor(restante/60000);
      const dias=Math.floor(minutos/1440);
      const horas=Math.floor((minutos%1440)/60);
      const mins=minutos%60;
      salida.textContent=(dias?dias+' d · ':'')+horas+' h · '+mins+' min';
    });
  }

  function renderSolicitudes(){
    const root=$('#promo-mis-solicitudes');
    if(!solicitudes.length){root.innerHTML='<p class="promo-muted">Todavía no tienes solicitudes de promoción.</p>';return;}
    root.innerHTML=solicitudes.map((s,index)=>renderSolicitud(s,index)).join('');
    actualizarContadores();
  }

  async function crearSolicitud(tipo){
    const avisoId=$('#promo-aviso').value;
    if(!avisoId){feedback('Selecciona primero uno de tus avisos.',true);return;}
    const paquete=paquetes.find(p=>p.tipo===tipo);
    if(!paquete){feedback('El paquete no está disponible.',true);return;}
    const btn=document.querySelector('[data-promo-type="'+tipo+'"]');
    btn.disabled=true;btn.textContent='Enviando…';
    try{
      const {error}=await client.rpc('crear_solicitud_promocion',{
        p_aviso_id:avisoId,p_tipo:tipo,p_paquete_id:paquete.id,p_nota_usuario:null
      });
      if(error)throw error;
      feedback('Solicitud enviada. Espera la revisión antes de realizar el pago.');
      await cargarSolicitudes();
    }catch(error){feedback(error.message||'No se pudo enviar la solicitud.',true);}
    finally{btn.textContent=tipo==='urgente'?'Solicitar Urgente':'Solicitar Destacado';actualizarMetaAviso();}
  }

  async function reportarPago(form){
    const solicitudId=form.dataset.paymentForm;
    const file=form.querySelector('[name="comprobante"]').files[0];
    const metodo=form.querySelector('[name="metodo"]').value;
    const referencia=form.querySelector('[name="referencia"]').value;
    if(!file){feedback('Selecciona la imagen del comprobante.',true);return;}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){
      feedback('El comprobante debe ser JPG, PNG o WebP y no superar 5 MB.',true);return;
    }
    const submit=form.querySelector('button[type="submit"]');submit.disabled=true;submit.textContent='Subiendo…';
    try{
      const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
      const path=usuario.id+'/'+solicitudId+'/'+crypto.randomUUID()+'.'+ext;
      const upload=await client.storage.from('comprobantes-promocion').upload(path,file,{contentType:file.type,upsert:false});
      if(upload.error)throw upload.error;
      const reporte=await client.rpc('reportar_pago_promocion',{
        p_solicitud_id:solicitudId,p_metodo:metodo,p_referencia:referencia||null,p_comprobante_path:path
      });
      if(reporte.error){
        // Si la RPC rechaza el reporte, evita dejar un archivo huérfano en Storage.
        const cleanup=await client.storage.from('comprobantes-promocion').remove([path]);
        if(cleanup.error)console.warn('No se pudo retirar el comprobante sin registro:',cleanup.error);
        throw reporte.error;
      }
      feedback('Comprobante enviado. El pago queda pendiente de validación.');
      await cargarSolicitudes();
    }catch(error){feedback(error.message||'No se pudo reportar el pago.',true);submit.disabled=false;submit.textContent='Enviar comprobante';}
  }

  async function iniciar(){
    if (typeof window.cargarHeaderCompartido === 'function') await window.cargarHeaderCompartido();
    client=await obtenerSupabaseClient();
    usuario=await Auth.requireAuth();
    if(!usuario){window.location.href='/login.html?redirect='+encodeURIComponent('/promocionar.html');return;}
    await Promise.all([cargarAvisos(),cargarCatalogo()]);
    actualizarMetaAviso();
    await cargarSolicitudes();
  }

  document.addEventListener('click',e=>{
    const avisoCard=e.target.closest('[data-aviso-id]');
    if(avisoCard)seleccionarAviso(avisoCard.dataset.avisoId);
    const scrollBtn=e.target.closest('[data-aviso-scroll]');
    if(scrollBtn){
      const rail=$('#promo-aviso-carousel');
      const direction=Number(scrollBtn.dataset.avisoScroll)||1;
      rail.scrollBy({left:direction*Math.max(rail.clientWidth*.78,240),behavior:'smooth'});
    }
    const btn=e.target.closest('[data-promo-type]');
    if(btn)crearSolicitud(btn.dataset.promoType);
    if(e.target.id==='promo-refresh')cargarSolicitudes().catch(err=>feedback(err.message,true));
  });
  document.addEventListener('submit',e=>{
    const form=e.target.closest('[data-payment-form]');
    if(form){e.preventDefault();reportarPago(form);}
  });
  setInterval(actualizarContadores,60000);
  iniciar().catch(error=>{console.error(error);feedback(error.message||'No se pudo cargar el módulo.',true);});
})();