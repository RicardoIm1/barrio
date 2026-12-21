// ==================== API CLIENT ====================
// El Barrio usa exclusivamente Supabase.
// No existe fallback ni dependencia de Google Apps Script.

(function limpiarSesionCorrupta() {
  const usuarioStr = localStorage.getItem('usuario');
  if (usuarioStr && !usuarioStr.trim().startsWith('{') && !usuarioStr.trim().startsWith('[')) {
    localStorage.removeItem('usuario');
    localStorage.removeItem('api_key');
  }
})();

const API_SUPABASE_URL = 'https://gnjaumpjerbbwlkcgxqa.supabase.co';
const API_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_x01F_xzyh5b-sZdwhKh6FQ_OzQVxMpN';

function getUsuarioLocal() {
  try {
    const raw = localStorage.getItem('usuario');
    if (!raw) return null;
    const usuario = JSON.parse(raw);
    return usuario && typeof usuario === 'object' ? usuario : null;
  } catch (_) {
    localStorage.removeItem('usuario');
    return null;
  }
}

async function getSupabaseClient() {
  if (window.__elBarrioGetSupabaseClient) return await window.__elBarrioGetSupabaseClient();
  if (window.__elBarrioSupabaseClient) return window.__elBarrioSupabaseClient;
  if (window.__elBarrioSupabaseClientPromise) return await window.__elBarrioSupabaseClientPromise;

  if (!window.supabase) {
    if (!window.__elBarrioSupabaseLoadPromise) {
      window.__elBarrioSupabaseLoadPromise = new Promise((resolve, reject) => {
        const existente = document.querySelector('script[data-el-barrio-supabase-sdk="1"]');
        if (existente) {
          existente.addEventListener('load', resolve, { once: true });
          existente.addEventListener('error', () => reject(new Error('No se pudo cargar Supabase JS')), { once: true });
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
        script.async = true;
        script.dataset.elBarrioSupabaseSdk = '1';
        script.onload = resolve;
        script.onerror = () => reject(new Error('No se pudo cargar Supabase JS'));
        document.head.appendChild(script);
      });
    }
    await window.__elBarrioSupabaseLoadPromise;
  }

  if (!window.supabase) throw new Error('Supabase JS no disponible');
  if (window.__elBarrioSupabaseClient) return window.__elBarrioSupabaseClient;
  if (window.__elBarrioSupabaseClientPromise) return await window.__elBarrioSupabaseClientPromise;

  window.__elBarrioSupabaseClientPromise = Promise.resolve().then(() => {
    if (window.__elBarrioSupabaseClient) return window.__elBarrioSupabaseClient;
    const client = window.supabase.createClient(API_SUPABASE_URL, API_SUPABASE_PUBLISHABLE_KEY);
    window.__elBarrioSupabaseClient = client;
    window.supabaseClient = client;
    return client;
  });

  try {
    return await window.__elBarrioSupabaseClientPromise;
  } catch (error) {
    window.__elBarrioSupabaseClientPromise = null;
    throw error;
  }
}

let metricasDashboardCache = null;
let metricasDashboardCacheAt = 0;
let metricasDashboardPending = null;

async function obtenerMetricasDashboard(opciones = {}) {
  const forzar = opciones === true || opciones?.force === true;
  if (metricasDashboardPending) return metricasDashboardPending;
  if (!forzar && metricasDashboardCache && Date.now() - metricasDashboardCacheAt < 8000) {
    return metricasDashboardCache;
  }

  const solicitud = (async () => {
    const client = await getSupabaseClient();
    const { data, error } = await client.rpc('obtener_metricas_dashboard');
    if (error) throw error;
    const resultado = typeof data === 'string' ? JSON.parse(data) : data;
    if (!resultado || typeof resultado !== 'object') {
      throw new Error('La respuesta de métricas no tiene un formato válido');
    }
    metricasDashboardCache = resultado;
    metricasDashboardCacheAt = Date.now();
    return resultado;
  })();

  metricasDashboardPending = solicitud;
  try {
    return await solicitud;
  } finally {
    if (metricasDashboardPending === solicitud) metricasDashboardPending = null;
  }
}

function respuestaOK(data = null, extra = {}) {
  return { success: true, data, ...extra };
}

function respuestaError(error) {
  const message = error?.message || String(error) || 'Error desconocido';
  return { success: false, error: message, details: error?.details || null, code: error?.code || null };
}

function normalizarAviso(aviso) {
  if (!aviso) return aviso;
  return {
    ...aviso,
    nombre_autor: aviso.usuarios?.nombre || aviso.autor?.nombre || aviso.nombre_autor || aviso.nombre_usuario || 'Usuario'
  };
}

function normalizarAvisos(avisos) {
  return (avisos || []).map(normalizarAviso);
}

async function enriquecerNombresAutores(avisos) {
  const client = await getSupabaseClient();
  const ids = [...new Set((avisos || []).map(a => a?.created_by).filter(Boolean))];
  const nombres = new Map();

  await Promise.all(ids.map(async id => {
    try {
      const { data, error } = await client.rpc('obtener_nombre_autor', { p_usuario_id: id });
      if (!error && data && String(data).trim()) nombres.set(id, String(data).trim());
    } catch (_) {}
  }));

  return (avisos || []).map(aviso => {
    const nombre = nombres.get(aviso.created_by);
    if (!nombre) return normalizarAviso(aviso);
    return {
      ...normalizarAviso(aviso),
      nombre_autor: nombre,
      usuario_nombre: nombre,
      usuarios: { ...(aviso.usuarios || {}), nombre }
    };
  });
}

async function supabaseAvisosList({ soloMios = false, filtros = {}, paginacion = null } = {}) {
  const client = await getSupabaseClient();
  const usuario = getUsuarioLocal();
  if (!usuario?.id) throw new Error('Sesión de usuario no disponible');

  let query = client
    .from('avisos')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (soloMios) query = query.eq('created_by', usuario.id);
  if (filtros?.categoria && filtros.categoria !== 'todos') query = query.eq('categoria', filtros.categoria);
  if (filtros?.status && filtros.status !== 'todos') query = query.eq('status', filtros.status);

  if (paginacion) {
    const pagina = Math.max(1, Number(paginacion.pagina) || 1);
    const limite = Math.min(1000, Math.max(1, Number(paginacion.limite) || 1000));
    const desde = (pagina - 1) * limite;
    query = query.range(desde, desde + limite - 1);
  }

  const { data, error, count } = await query;
  if (error) throw error;
  const avisos = await enriquecerNombresAutores(data || []);
  return respuestaOK({ datos: avisos, total: count ?? avisos.length });
}

async function supabasePeticion(accion, datos = {}) {
  const client = await getSupabaseClient();
  const usuario = getUsuarioLocal();

  switch (accion) {
    case 'OBTENER_AVISO_POR_ID': {
      const id = String(datos?.id || '').trim();
      if (!id) throw new Error('ID de aviso no proporcionado');
      const { data, error } = await client
        .from('avisos')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return respuestaOK(null);

      const { data: resumenRaw, error: resumenError } = await client.rpc('obtener_resumen_interacciones_avisos', {
        p_aviso_ids: [id]
      });
      if (resumenError) throw resumenError;
      const resumen = typeof resumenRaw === 'string' ? JSON.parse(resumenRaw) : (resumenRaw || {});
      const conteo = resumen[id];
      if (!conteo) throw new Error('No se pudo confirmar el resumen de interacciones de esta publicación');

      let aviso = normalizarAviso(data);
      if (aviso?.created_by) {
        const { data: nombre, error: nombreError } = await client.rpc('obtener_nombre_autor', { p_usuario_id: aviso.created_by });
        if (!nombreError && nombre) {
          aviso.nombre_autor = String(nombre).trim();
          aviso.usuario_nombre = String(nombre).trim();
        }
      }
      const likes = Number(conteo.likes || 0);
      const dislikes = Number(conteo.dislikes || 0);
      return respuestaOK({
        ...aviso,
        vistas: Number(conteo.vistas ?? aviso.vistas ?? 0),
        likes,
        dislikes,
        votos_positivos: likes,
        votos_negativos: dislikes,
        comentarios_count: Number(conteo.comentarios || 0)
      });
    }

    case 'REGISTRAR_VISTA': {
      const id = String(datos?.id || '').trim();
      if (!id) throw new Error('ID de aviso no proporcionado');
      const { data, error } = await client.rpc('registrar_vista_aviso', { p_aviso_id: id });
      if (error) throw error;
      const resultado = typeof data === 'string' ? JSON.parse(data) : (data || {});
      if (!resultado.success) throw new Error(resultado.error || 'No se pudo registrar la vista');
      return respuestaOK(resultado, { vistas: Number(resultado.vistas || 0) });
    }

    case 'LISTAR_AVISOS_PUBLICOS': {
      let query = client
        .from('avisos')
        .select('*', { count: 'exact' })
        .eq('status', 'activo')
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (datos?.categoria && datos.categoria !== 'todos') query = query.eq('categoria', datos.categoria);
      const pagina = Math.max(1, Number(datos?.pagina) || 1);
      const limite = Math.min(500, Math.max(1, Number(datos?.limite) || 200));
      const desde = (pagina - 1) * limite;
      query = query.range(desde, desde + limite - 1);
      const { data, error, count } = await query;
      if (error) throw error;
      const avisos = normalizarAvisos(data);
      if (avisos.length) {
        const ids = avisos.map(a => a.id).filter(Boolean);
        const { data: resumenRaw, error: resumenError } = await client.rpc('obtener_resumen_interacciones_avisos', {
          p_aviso_ids: ids
        });
        if (resumenError) throw resumenError;
        const resumen = typeof resumenRaw === 'string' ? JSON.parse(resumenRaw) : (resumenRaw || {});
        avisos.forEach(aviso => {
          const conteo = resumen[String(aviso.id)];
          if (!conteo) throw new Error('No se pudo confirmar el resumen de interacciones de una publicación');
          const likes = Number(conteo.likes || 0);
          const dislikes = Number(conteo.dislikes || 0);
          aviso.vistas = Number(conteo.vistas ?? aviso.vistas ?? 0);
          aviso.likes = likes;
          aviso.dislikes = dislikes;
          aviso.votos_positivos = likes;
          aviso.votos_negativos = dislikes;
          aviso.comentarios_count = Number(conteo.comentarios || 0);
        });
      }
      return respuestaOK({ datos: avisos, total: count ?? avisos.length });
    }

    case 'LISTAR_TODOS_AVISOS':
      return await supabaseAvisosList({ filtros: datos, paginacion: datos });

    case 'LISTAR_MIS_AVISOS':
      return await supabaseAvisosList({ soloMios: true, filtros: datos, paginacion: datos });

    case 'LISTAR': {
      const coleccion = String(datos.coleccion || '').toUpperCase();
      if (coleccion === 'AVISOS') return await supabaseAvisosList({ filtros: datos, paginacion: datos });
      if (coleccion === 'USUARIOS') {
        let query = client.from('usuarios').select('*', { count: 'exact' });
        if (datos?.id) query = query.eq('id', datos.id);
        const { data, error, count } = await query;
        if (error) throw error;
        return respuestaOK({ datos: data || [], total: count ?? (data || []).length });
      }
      throw new Error(`Colección no soportada: ${coleccion}`);
    }

    case 'CREAR': {
      const coleccion = String(datos.coleccion || '').toUpperCase();
      if (coleccion !== 'AVISOS') throw new Error(`Colección no soportada: ${coleccion}`);
      if (!usuario?.id) throw new Error('Sesión de usuario no disponible');
      const payload = { ...(datos.datos || {}), created_by: usuario.id };
      const { data, error } = await client.from('avisos').insert(payload).select().single();
      if (error) throw error;
      return respuestaOK(data);
    }

    case 'ACTUALIZAR': {
      const coleccion = String(datos.coleccion || '').toUpperCase();
      const tabla = coleccion === 'AVISOS' ? 'avisos' : coleccion === 'USUARIOS' ? 'usuarios' : null;
      if (!tabla) throw new Error(`Colección no soportada: ${coleccion}`);
      const { data, error } = await client.from(tabla).update(datos.datos || {}).eq('id', datos.id).select().single();
      if (error) throw error;
      return respuestaOK(data);
    }

    case 'ELIMINAR': {
      const coleccion = String(datos.coleccion || '').toUpperCase();
      const tabla = coleccion === 'AVISOS' ? 'avisos' : coleccion === 'USUARIOS' ? 'usuarios' : null;
      const id = String(datos?.id || '').trim();
      if (!tabla) throw new Error(`Colección no soportada: ${coleccion}`);
      if (!id) throw new Error('ID de registro no proporcionado');

      if (tabla === 'avisos') {
        // Primero recuperamos las URLs y marcamos el aviso como eliminado.
        const { data: aviso, error: avisoError } = await client
          .from('avisos')
          .select('id,status,imagen_url,video_url')
          .eq('id', id)
          .single();
        if (avisoError) throw avisoError;
        if (!aviso) throw new Error('No se encontró el aviso.');

        const { data, error } = await client
          .from('avisos')
          .update({ status: 'eliminado' })
          .eq('id', id)
          .select('id,status')
          .single();
        if (error) throw error;
        if (!data || data.status !== 'eliminado') {
          throw new Error('El aviso no fue eliminado. Supabase no permitió la operación o el registro no existe.');
        }

        // Las publicaciones nuevas conservan sus archivos en /nuevo/; las ediciones
        // usan el ID del aviso. Se aceptan ambas estructuras, pero solo en este proyecto.
        const origenSupabase = new URL(client.supabaseUrl || 'https://gnjaumpjerbbwlkcgxqa.supabase.co').origin;
        const marcador = '/storage/v1/object/public/media/';
        const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const rutas = new Set();
        const rutasNoReconocidas = [];

        [aviso.imagen_url, aviso.video_url].filter(Boolean).forEach((valor) => {
          try {
            const urlMedia = new URL(valor, origenSupabase);
            if (urlMedia.origin !== origenSupabase) return;
            const posicion = urlMedia.pathname.indexOf(marcador);
            if (posicion < 0) return;

            const ruta = decodeURIComponent(urlMedia.pathname.slice(posicion + marcador.length));
            const partes = ruta.split('/');
            const estructuraValida =
              partes.length === 4 &&
              partes[0] === 'avisos' &&
              uuidValido.test(partes[1] || '') &&
              (partes[2] === 'nuevo' || partes[2] === id) &&
              !!partes[3] &&
              !partes.some((parte) => parte === '.' || parte === '..');

            if (!estructuraValida) {
              rutasNoReconocidas.push(ruta);
              return;
            }
            rutas.add(ruta);
          } catch (_) {
            // URLs externas o malformadas no deben convertirse en rutas de Storage.
          }
        });

        let mediaEliminada = rutasNoReconocidas.length === 0;
        let advertenciaMedia = rutasNoReconocidas.length
          ? 'Hay una URL del bucket media cuya ruta no coincide con la estructura esperada; se dejó intacta por seguridad.'
          : null;

        if (rutas.size) {
          const listaRutas = [...rutas];
          const { data: objetosEliminados, error: storageError } = await client
            .storage.from('media').remove(listaRutas);

          if (storageError) {
            mediaEliminada = false;
            advertenciaMedia = storageError.message || 'No se pudo eliminar el archivo de Storage.';
            console.error('Aviso eliminado, pero falló la limpieza de Storage:', listaRutas, storageError);
          } else if (!Array.isArray(objetosEliminados) || objetosEliminados.length < listaRutas.length) {
            mediaEliminada = false;
            advertenciaMedia = 'Supabase no confirmó la eliminación de todos los archivos vinculados.';
            console.warn('Storage no confirmó todos los borrados:', { solicitados: listaRutas, respuesta: objetosEliminados });
          }
        }

        return respuestaOK(data, { mediaEliminada, advertenciaMedia });
      }

      const { data, error } = await client.from(tabla).delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('El registro no fue eliminado. Supabase no permitió la operación o el registro no existe.');
      return respuestaOK(data[0]);
    }

    case 'LISTAR_USUARIOS':
    case 'OBTENER_USUARIOS': {
      const { data, error, count } = await client.from('usuarios').select('*', { count: 'exact' }).order('fecha_registro', { ascending: false });
      if (error) throw error;
      return respuestaOK({ datos: data || [], total: count ?? (data || []).length });
    }

    case 'ELIMINAR_USUARIO': {
      const id = String(datos?.id || '').trim();
      if (!id) throw new Error('ID de usuario no proporcionado');
      const { data, error } = await client.from('usuarios').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('El usuario no fue eliminado. Supabase no permitió la operación o el registro no existe.');
      return respuestaOK(data[0]);
    }

    case 'APROBAR_AVISO': {
      const { data, error } = await client.from('avisos').update({ status: 'activo' }).eq('id', datos.id).select().single();
      if (error) throw error;
      return respuestaOK(data);
    }

    case 'RECHAZAR_AVISO': {
      const { data, error } = await client.from('avisos').update({ status: 'rechazado' }).eq('id', datos.id).select().single();
      if (error) throw error;
      return respuestaOK(data);
    }

    case 'OBTENER_MIS_VOTOS': {
      if (!usuario?.id) return respuestaOK([]);
      const { data, error } = await client
        .from('votos')
        .select('aviso_id,tipo')
        .eq('usuario_id', usuario.id);
      if (error) throw error;
      return respuestaOK(data || []);
    }

    case 'VOTAR_AVISO': {
      const avisoId = String(datos?.aviso_id || '').trim();
      const entrada = String(datos?.tipo || '').trim().toLowerCase();
      const tipo = entrada === 'like' ? 'positivo' : entrada === 'dislike' ? 'negativo' : entrada;
      if (!avisoId) throw new Error('ID de aviso no proporcionado');
      if (!['positivo', 'negativo'].includes(tipo)) throw new Error('Tipo de voto no válido');
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.user?.id) throw new Error('Debes iniciar sesión para votar');
      const { data, error } = await client.rpc('votar_aviso', { p_aviso_id: avisoId, p_tipo: tipo });
      if (error) throw error;
      const resultado = typeof data === 'string' ? JSON.parse(data) : (data || {});
      return respuestaOK(resultado, { tipo: resultado.tipo ?? null, likes: Number(resultado.positivos || 0), dislikes: Number(resultado.negativos || 0) });
    }

    case 'LISTAR_COMENTARIOS': {
      const avisoId = String(datos?.avisoId || datos?.aviso_id || '').trim();
      if (!avisoId) throw new Error('ID de aviso no proporcionado para listar comentarios');

      const { data, error } = await client
        .from('comentarios')
        .select('id,aviso_id,usuario_id,nombre_autor,contenido,created_at')
        .eq('aviso_id', avisoId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const comentarios = (data || []).map(comentario => ({
        ...comentario,
        usuario_nombre: comentario.nombre_autor || 'Anónimo',
        autor: comentario.nombre_autor || 'Anónimo',
        comentario: comentario.contenido,
        texto: comentario.contenido,
        fecha: comentario.created_at
      }));

      return respuestaOK({ datos: comentarios, total: comentarios.length });
    }

    case 'AGREGAR_COMENTARIO': {
      const avisoId = String(datos?.avisoId || datos?.aviso_id || '').trim();
      const contenido = String(datos?.texto || datos?.contenido || '').trim();
      if (!avisoId) throw new Error('ID de aviso no proporcionado');
      if (!contenido) throw new Error('El comentario no puede estar vacío');

      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      const authUserId = sessionData?.session?.user?.id;
      if (!authUserId) throw new Error('Debes iniciar sesión para comentar');

      const nombreAutor = String(datos?.autor || usuario?.nombre || sessionData.session.user.email || 'Usuario').trim();
      const { data, error } = await client
        .from('comentarios')
        .insert({
          aviso_id: avisoId,
          usuario_id: authUserId,
          nombre_autor: nombreAutor,
          contenido
        })
        .select('id,aviso_id,usuario_id,nombre_autor,contenido,created_at')
        .single();

      if (error) throw error;
      return respuestaOK(data);
    }

    case 'ESTADISTICAS_AVANZADAS':
    case 'OBTENER_METRICAS_DASHBOARD': {
      const metricas = await obtenerMetricasDashboard();
      return respuestaOK(metricas);
    }

    case 'REGISTRAR_VISITA_SITIO': {
      const { data, error } = await client.rpc('registrar_visita_sitio', {
        p_pagina: String(datos?.pagina || '/').slice(0, 180),
        p_session_id: String(datos?.session_id || '')
      });
      if (error) throw error;
      return respuestaOK(data || {});
    }

    default:
      throw new Error(`Acción no soportada por Supabase: ${accion}`);
  }
}

class API {
  static async peticion(accion, datos = {}) {
    try {
      return await supabasePeticion(accion, datos);
    } catch (error) {
      console.error(`Error Supabase en ${accion}:`, error);
      return respuestaError(error);
    }
  }

  static async registro(datos) {
    const client = await getSupabaseClient();
    const email = String(datos?.email || '').trim().toLowerCase();
    const password = String(datos?.password || '');
    if (!email || !password) throw new Error('Correo y contraseña son obligatorios');
    if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

    const metadata = {
      nombre: String(datos?.nombre || '').trim(),
      telefono: String(datos?.telefono || '').trim(),
      direccion: String(datos?.direccion || '').trim(),
      categorias: String(datos?.categorias || '').trim(),
      rol: 'usuario',
      privacy_notice_ack: datos?.privacyNoticeAck === true,
      privacy_notice_version: String(datos?.privacyNoticeVersion || ''),
      privacy_notice_blob_sha: String(datos?.privacyNoticeBlobSha || ''),
      commitment_accept: datos?.commitmentAccept === true,
      commitment_version: String(datos?.commitmentVersion || ''),
      commitment_blob_sha: String(datos?.commitmentBlobSha || '')
    };

    const { data, error } = await client.auth.signUp({ email, password, options: { data: metadata } });
    if (error) throw error;

    const session = data?.session || null;
    const user = data?.user || null;
    let usuario = null;

    if (user && session) {
      usuario = {
        id: user.id,
        email: user.email,
        nombre: user.user_metadata?.nombre || email.split('@')[0],
        rol: user.user_metadata?.rol || 'usuario',
        activo: true
      };
      try {
        const { data: perfil, error: perfilError } = await client.from('usuarios').select('id,email,nombre,rol,activo').eq('id', user.id).maybeSingle();
        if (!perfilError && perfil) usuario = { ...usuario, ...perfil };
      } catch (_) {}
      localStorage.setItem('usuario', JSON.stringify(usuario));
      if (session.access_token) localStorage.setItem('api_key', session.access_token);
    }

    return {
      success: true,
      data: { user, session, usuario, requiere_confirmacion: !!user && !session, api_key: session?.access_token || null },
      user,
      usuario,
      api_key: session?.access_token || null
    };
  }

  static getUsuarioActual() { return getUsuarioLocal(); }
  static async request(accion, datos = {}) { return await API.peticion(accion, datos); }
  static async registrarVista(id) { return await API.peticion('REGISTRAR_VISTA', { id }); }
  static async registrarClickWhatsApp(id) {
    try {
      const client = await getSupabaseClient();
      const { data, error } = await client.rpc('registrar_click_whatsapp', { p_aviso_id: id });
      if (error) throw error;
      return respuestaOK(data);
    } catch (error) {
      console.warn('No se pudo registrar el click de WhatsApp:', error);
      return respuestaError(error);
    }
  }
  static async votarAviso(avisoId, tipo) { return await API.peticion('VOTAR_AVISO', { aviso_id: avisoId, tipo }); }
}

window.API = API;
window.getSupabaseClient = getSupabaseClient;
window.obtenerMetricasDashboard = obtenerMetricasDashboard;

API.listarPublicos = async function (filtros = {}, paginacion = {}) {
  const limiteSolicitado = Number(paginacion?.limite) || 1000;
  const limiteSeguro = Math.min(1000, Math.max(1, limiteSolicitado));
  const parametros = { ...(filtros || {}), ...(paginacion || {}), limite: limiteSeguro };
  const resultado = await API.peticion('LISTAR_AVISOS_PUBLICOS', parametros);
  if (resultado?.success && resultado?.data) return { ...resultado, datos: resultado.data.datos || [], total: resultado.data.total ?? (resultado.data.datos || []).length };
  return resultado;
};

API.eliminarMultimediaDesvinculada = async function (urls = []) {
  const valores = [...new Set((Array.isArray(urls) ? urls : [urls]).filter(Boolean).map(String))];
  if (!valores.length) return { eliminados: 0 };

  const client = await getSupabaseClient();
  const origenSupabase = new URL(client.supabaseUrl || 'https://gnjaumpjerbbwlkcgxqa.supabase.co').origin;
  const marcador = '/storage/v1/object/public/media/';
  const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const rutas = new Set();

  valores.forEach((valor) => {
    try {
      const urlMedia = new URL(valor, origenSupabase);
      if (urlMedia.origin !== origenSupabase) return;
      const posicion = urlMedia.pathname.indexOf(marcador);
      if (posicion < 0) return;

      const ruta = decodeURIComponent(urlMedia.pathname.slice(posicion + marcador.length));
      const partes = ruta.split('/');
      if (
        partes.length !== 4 ||
        partes[0] !== 'avisos' ||
        !uuidValido.test(partes[1] || '') ||
        !partes[2] ||
        !partes[3] ||
        partes.some((parte) => parte === '.' || parte === '..')
      ) {
        throw new Error('La ruta multimedia no coincide con la estructura segura de El Barrio.');
      }
      rutas.add(ruta);
    } catch (error) {
      if (error instanceof TypeError) return;
      throw error;
    }
  });

  const listaRutas = [...rutas];
  if (!listaRutas.length) return { eliminados: 0 };

  // La política de Storage permite retirar el objeto solo si ya no está referenciado
  // por una publicación, o si su publicación está marcada como eliminada.
  const { data, error } = await client.storage.from('media').remove(listaRutas);
  if (error) throw error;
  if (!Array.isArray(data) || data.length < listaRutas.length) {
    throw new Error('Supabase no confirmó la retirada de todos los archivos multimedia desvinculados.');
  }
  return { eliminados: data.length, rutas: listaRutas };
};



API.listar = async function (coleccion, filtros = {}, paginacion = {}) {
  const nombre = String(coleccion || '').toUpperCase();
  const resultado = await API.peticion('LISTAR', { coleccion: nombre, ...(filtros || {}), ...(paginacion || {}) });
  if (resultado?.success && resultado?.data) return { ...resultado, datos: resultado.data.datos || [], total: resultado.data.total ?? (resultado.data.datos || []).length };
  return resultado;
};

// Cargar estadísticas personales como módulo independiente.
// Se activa solo si el usuario actual no es administrador.
(function cargarModuloEstadisticasUsuario() {
  function cargar() {
    if (!document.querySelector('body')) return;
    if (!document.getElementById('estadisticas-usuario') && !localStorage.getItem('usuario')) return;
    if (document.querySelector('script[data-el-barrio-estadisticas-usuario="1"]')) return;
    const script = document.createElement('script');
    script.src = '/js/estadisticas-usuario.js?v=20261110-2';
    script.async = true;
    script.dataset.elBarrioEstadisticasUsuario = '1';
    script.onerror = () => console.warn('No se pudo cargar el módulo de estadísticas personales.');
    document.head.appendChild(script);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cargar, { once: true });
  else cargar();
})();


console.log('✅ API de El Barrio: Supabase exclusivo, sin Google Apps Script');