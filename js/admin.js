// ==============================================================
// ADMIN.JS
// ==============================================================
console.log("ℹ️ admin.js: controlador embebido de admin.html activo.");

const EL_BARRIO_TIME_ZONE = "America/Bahia_Banderas";

/* Feedback administrativo sin diálogos nativos del navegador. */
function notificarAdmin(mensaje, tipo) {
  const texto = String(mensaje ?? "");
  const clase = tipo || (/error|obligatorio|no se pudo|no disponible|fall[oó]|rechaz/i.test(texto) ? "error" : "success");
  if (typeof window.elBarrioToast === "function") window.elBarrioToast(texto, clase);
  else console[clase === "error" ? "error" : "log"]("[El Barrio]", texto);
}
function confirmarAdmin(mensaje) {
  return new Promise((resolve) => {
    document.getElementById("confirmacion-admin-overlay")?.remove();
    const overlay = document.createElement("div"); overlay.id = "confirmacion-admin-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(15,27,39,.48);backdrop-filter:blur(5px);";
    const dialogo = document.createElement("section"); dialogo.setAttribute("role","alertdialog"); dialogo.setAttribute("aria-modal","true"); dialogo.setAttribute("aria-label","Confirmar acción");
    dialogo.style.cssText = "width:min(100%,390px);box-sizing:border-box;padding:22px;border:1px solid #e1e8ef;border-radius:18px;background:#fff;color:#263746;box-shadow:0 20px 60px rgba(12,24,38,.25);font:500 14px/1.5 system-ui,sans-serif;";
    const texto = document.createElement("p"); texto.textContent = mensaje; texto.style.cssText = "margin:0 0 20px;font-size:15px;";
    const botones = document.createElement("div"); botones.style.cssText = "display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;";
    let resuelto = false;
    const finalizar = (valor) => { if (resuelto) return; resuelto = true; document.removeEventListener("keydown", teclaEscape); overlay.remove(); resolve(valor); };
    const teclaEscape = (evento) => { if (evento.key === "Escape") finalizar(false); };
    const crearBoton = (etiqueta, confirmar) => { const boton = document.createElement("button"); boton.type = "button"; boton.textContent = etiqueta; boton.style.cssText = "min-height:40px;padding:9px 16px;border:0;border-radius:11px;font:600 13px system-ui;cursor:pointer;background:" + (confirmar ? "#2c3e50;color:#fff;" : "#edf1f5;color:#34495e;"); boton.addEventListener("click", () => finalizar(confirmar)); return boton; };
    botones.append(crearBoton("Cancelar",false),crearBoton("Confirmar",true)); dialogo.append(texto,botones); overlay.appendChild(dialogo);
    overlay.addEventListener("click",(evento) => { if (evento.target === overlay) finalizar(false); }); document.addEventListener("keydown",teclaEscape); document.body.appendChild(overlay); botones.querySelector("button:last-child")?.focus();
  });
}

async function obtenerMetricasPublicacionesUsuario(client, usuarioId) {
  const { data, error } = await client.rpc("obtener_metricas_publicaciones_usuario", {
    p_usuario_id: usuarioId
  });
  if (error) throw error;
  const resultado = typeof data === "string" ? JSON.parse(data) : (data || {});
  const lista = Array.isArray(resultado.avisos) ? resultado.avisos : [];
  const porAviso = new Map(lista.map(aviso => [String(aviso.id), {
    positivos: Number(aviso.likes || 0),
    negativos: Number(aviso.dislikes || 0),
    comentarios: Number(aviso.comentarios || 0)
  }]));
  const positivos = Number(resultado.likes || 0);
  const negativos = Number(resultado.dislikes || 0);
  const comentarios = Number(resultado.comentarios || 0);
  return {
    lista,
    porAviso,
    avisos: Number(resultado.publicaciones || 0),
    activos: Number(resultado.publicaciones_activas || 0),
    vistas: Number(resultado.vistas || 0),
    positivos,
    negativos,
    comentarios,
    interacciones: positivos + negativos + comentarios
  };
}

(function inicializarPerfilAdmin() {
  const escapar = (valor) => {
    const div = document.createElement("div");
    div.textContent = valor == null ? "" : String(valor);
    return div.innerHTML;
  };
  const formatearFecha = (valor) => {
    if (!valor) return "No disponible";
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    return fecha.toLocaleString("es-MX", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: EL_BARRIO_TIME_ZONE,
    });
  };
  const categoriasPerfil = [
    ["urgente","Urgente"],["escuelas","Escuelas"],["servicios","Servicios"],
    ["comercios","Comercios"],["eventos","Eventos"],["gobierno","Gobierno"],["varios","Varios"]
  ];
  function mostrarPerfil(p) {
    const contenedor = document.getElementById("perfil-info");
    if (!contenedor) return;
    p = p || {};
    const nombre = p.nombre || p.name || "Usuario";
    const iniciales = nombre.trim().split(/\s+/).slice(0,2).map(x => x.charAt(0)).join("").toUpperCase() || "U";
    const categoriasRaw = Array.isArray(p.categorias) ? p.categorias : String(p.categorias || "todas").split(",");
    const etiquetasCategorias = categoriasRaw.map(c => String(c).trim()).filter(Boolean)
      .map(c => '<span class="perfil-chip">' + escapar(categoriasPerfil.find(x => x[0] === c.toLowerCase())?.[1] || c) + '</span>').join("");
    const rol = String(p.rol || "usuario");
    const estadoActivo = p.activo !== false;
    const fechaRegistro = p.fecha_registro ? formatearFecha(p.fecha_registro) : "No disponible";
    const ultimoAcceso = p.ultimo_acceso ? formatearFecha(p.ultimo_acceso) : "No disponible";
    const valor = (v, fallback = "No disponible") => escapar(v === null || v === undefined || v === "" ? fallback : v);
    contenedor.innerHTML = `
      <div class="perfil-hero">
        <div class="perfil-avatar" aria-hidden="true">${escapar(iniciales)}</div>
        <div class="perfil-hero-copy">
          <span class="perfil-kicker">ESPACIO PERSONAL</span>
          <h2>${escapar(nombre)}</h2>
          <p>Administra tus datos y consulta la actividad de tu cuenta.</p>
        </div>
        <span class="perfil-status ${estadoActivo ? "" : "inactivo"}">${estadoActivo ? "Cuenta activa" : "Cuenta inactiva"}</span>
      </div>
      <form id="form-mi-perfil" class="perfil-edicion">
        <div class="perfil-layout">
          <section class="perfil-card">
            <div class="perfil-card-head">
              <h3>Datos personales</h3>
              <p>Esta información ayuda a identificarte dentro de la comunidad.</p>
            </div>
            <div class="perfil-edit-grid">
              <div class="campo"><label for="perfil-nombre">Nombre</label><input id="perfil-nombre" name="nombre" type="text" maxlength="100" required value="${escapar(nombre === "Usuario" ? "" : nombre)}" autocomplete="name"></div>
              <div class="campo"><label for="perfil-email">Correo electrónico</label><input id="perfil-email" type="email" value="${escapar(p.email || "")}" readonly disabled><small>El correo de acceso no se modifica desde este formulario.</small></div>
              <div class="campo"><label for="perfil-telefono">Teléfono</label><input id="perfil-telefono" name="telefono" type="tel" maxlength="30" value="${escapar(p.telefono || "")}" placeholder="Tu número de contacto" autocomplete="tel"></div>
            </div>
            <div class="perfil-save-row">
              <button class="boton" type="submit">Guardar cambios</button>
              <span id="perfil-estado-guardado" role="status" aria-live="polite"></span>
            </div>
          </section>
          <div class="perfil-columna-secundaria">
            <section class="perfil-card">
              <div class="perfil-card-head">
                <h3>Información de cuenta</h3>
                <p>Datos de acceso y configuración asignada.</p>
              </div>
              <div class="perfil-details">
                <div class="perfil-detail"><span>Rol</span><strong>${valor(rol === "admin" ? "Administrador" : "Usuario")}</strong></div>
                <div class="perfil-detail"><span>Estado</span><strong>${estadoActivo ? "Activo" : "Inactivo"}</strong></div>
                <div class="perfil-detail wide"><span>Categorías permitidas</span><div class="perfil-chip-list">${etiquetasCategorias || '<span class="perfil-chip">Sin categorías</span>'}</div></div>
                <div class="perfil-detail wide"><span>Fecha de registro</span><strong>${valor(fechaRegistro)}</strong></div>
                <div class="perfil-detail wide"><span>Último acceso</span><strong>${valor(ultimoAcceso)}</strong></div>
              </div>
            </section>
            <section class="perfil-card" style="margin-top:12px">
              <div class="perfil-card-head">
                <h3>Actividad en El Barrio</h3>
                <p>Un resumen de tu participación.</p>
              </div>
              <div class="perfil-stats">
                <div class="perfil-stat"><strong id="perfil-avisos-publicados">…</strong><span>Avisos publicados</span></div>
                <div class="perfil-stat"><strong id="perfil-vistas">…</strong><span>Vistas</span></div>
                <div class="perfil-stat"><strong id="perfil-interacciones">…</strong><span>Interacciones</span></div>
                <div class="perfil-stat"><strong>${valor(p.puntos_confianza, "0")}</strong><span>Puntos de confianza</span></div>
                <div class="perfil-stat"><strong>${valor(p.reportes_recibidos, "0")}</strong><span>Reportes recibidos</span></div>
              </div>
            </section>
            <section class="perfil-notificaciones guia-perfil-acceso">
              <div>
                <span class="perfil-kicker">AYUDA Y ORIENTACIÓN</span>
                <h3>Conoce cómo funciona El Barrio</h3>
                <p>Consulta nuevamente la guía para explorar avisos, crear tu cuenta y publicar.</p>
              </div>
              <button type="button" class="notificaciones-toggle guia-abrir-btn" id="abrir-guia-bienvenida">
                <span class="guia-abrir-icono" aria-hidden="true">↗</span>
                <span class="toggle-label">Consultar guía</span>
              </button>
            </section>
            <section class="perfil-notificaciones">
              <div>
                <span class="perfil-kicker">PREFERENCIAS</span>
                <h3>Notificaciones</h3>
                <p>Recibe avisos relevantes de la actividad de El Barrio.</p>
              </div>
              <button type="button" class="notificaciones-toggle" id="activar-notificaciones"
                role="switch" aria-checked="false" aria-label="Activar notificaciones" title="Activar notificaciones">
                <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
                <span class="toggle-label">Desactivadas</span>
              </button>
            </section>
          </div>
        </div>
      </form>`;
    window.ElBarrioPush?.actualizarPreferencias?.();
    const form = document.getElementById("form-mi-perfil");
    if (form && form.dataset.init !== "1") {
      form.dataset.init = "1";
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const estado = document.getElementById("perfil-estado-guardado");
        const nombre = form.elements.nombre.value.trim();
        const telefono = form.elements.telefono.value.trim();
        if (!nombre) { estado.textContent = "El nombre es obligatorio."; return; }
        const boton = form.querySelector('button[type="submit"]');
        boton.disabled = true; estado.textContent = "Guardando…";
        try {
          const client = await window.obtenerSupabaseClient();
          const { data: auth, error: authError } = await client.auth.getUser();
          if (authError || !auth?.user?.id) throw authError || new Error("Sesión no disponible.");
          const { data, error } = await client.from("usuarios").update({ nombre, telefono }).eq("id", auth.user.id)
            .select("id,email,nombre,rol,categorias,activo,telefono,fecha_registro,ultimo_acceso,puntos_confianza,nivel,avisos_publicados,reportes_recibidos").single();
          if (error) throw error;
          const local = JSON.parse(localStorage.getItem("usuario") || "{}");
          local.nombre = data.nombre; local.telefono = data.telefono;
          localStorage.setItem("usuario", JSON.stringify(local));
          const metricas = await obtenerMetricasPublicacionesUsuario(client, auth.user.id);
          data.avisos_publicados = metricas.avisos;
          mostrarPerfil(data);
          const mostrarMetrica = (id, valor) => {
            const nodo = document.getElementById(id);
            if (nodo) nodo.textContent = Number(valor || 0).toLocaleString("es-MX");
          };
          mostrarMetrica("perfil-avisos-publicados", metricas.avisos);
          mostrarMetrica("perfil-vistas", metricas.vistas);
          mostrarMetrica("perfil-interacciones", metricas.interacciones);
          const nuevoEstado = document.getElementById("perfil-estado-guardado");
          if (nuevoEstado) nuevoEstado.textContent = "Cambios guardados.";
          if (typeof window.inicializarHeaderAuth === "function") window.inicializarHeaderAuth();
        } catch (error) {
          console.error("Error guardando perfil:", error);
          estado.textContent = error.message || "No se pudieron guardar los cambios.";
        } finally {
          const actual = document.querySelector('#form-mi-perfil button[type="submit"]');
          if (actual) actual.disabled = false;
        }
      });
    }
  }
  async function cargarPerfil() {
    const contenedor = document.getElementById("perfil-info");
    if (!contenedor) return;
    try {
      const local = JSON.parse(localStorage.getItem("usuario") || "null");
      if (local) mostrarPerfil(local);
    } catch (e) {
      console.warn("⚠️ No se pudo leer el perfil local:", e);
    }
    try {
      const client = await window.obtenerSupabaseClient();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError || !authData?.user?.id) return;
      const { data, error } = await client
        .from("usuarios")
        .select(
          `id,email,nombre,rol,categorias,activo,telefono,fecha_registro,ultimo_acceso,puntos_confianza,nivel,avisos_publicados,reportes_recibidos,reportes_realizados,votos_positivos_recibidos,votos_negativos_recibidos,fecha_verificacion,sancion_hasta`,
        )
        .eq("id", authData.user.id)
        .maybeSingle();
      if (error) {
        console.error("❌ Error cargando perfil desde Supabase:", error);
        return;
      }
      if (data) {
        const metricas = await obtenerMetricasPublicacionesUsuario(client, authData.user.id);
        data.avisos_publicados = metricas.avisos;
        mostrarPerfil(data);
        const mostrarMetrica = (id, valor) => {
          const nodo = document.getElementById(id);
          if (nodo) nodo.textContent = Number(valor || 0).toLocaleString("es-MX");
        };
        mostrarMetrica("perfil-avisos-publicados", metricas.avisos);
        mostrarMetrica("perfil-vistas", metricas.vistas);
        mostrarMetrica("perfil-interacciones", metricas.interacciones);
        const local = JSON.parse(localStorage.getItem("usuario") || "{}");
        local.nombre = data.nombre; local.telefono = data.telefono;
        localStorage.setItem("usuario", JSON.stringify(local));
        if (typeof window.inicializarHeaderAuth === "function") window.inicializarHeaderAuth();
      }
    } catch (error) {
      console.error("❌ Error inesperado cargando perfil:", error);
    }
  }
  window.cargarPerfilAdmin = cargarPerfil;
})();

(function inicializarPestanasAdmin() {
  function resaltarCrearAvisoTrasLogin() {
    const boton=document.querySelector('#admin-tabs .filtro[data-tab="nuevo"]');
    if(!boton || sessionStorage.getItem("elbarrio_resaltar_crear_aviso")!=="1") return;
    sessionStorage.removeItem("elbarrio_resaltar_crear_aviso");
    const estilos=document.createElement("style");
    estilos.id="estilo-resaltar-crear-aviso";
    estilos.textContent='#admin-tabs .filtro.crear-aviso-destacado{background:#fff4d8!important;color:#75500d!important;border:2px solid #d4a043!important;box-shadow:0 0 0 3px rgba(212,160,67,.18),0 5px 16px rgba(160,112,25,.18)!important;animation:crearAvisoPulso 1.25s ease-in-out 3} @keyframes crearAvisoPulso{0%,100%{transform:scale(1);box-shadow:0 0 0 2px rgba(212,160,67,.12)}50%{transform:scale(1.07);box-shadow:0 0 0 6px rgba(212,160,67,.24)}}';
    document.head.appendChild(estilos);
    boton.classList.add("crear-aviso-destacado");
    boton.addEventListener("click",function(){boton.classList.remove("crear-aviso-destacado");},{once:true});
  }
  function activarPestana(tabName) {
    const botones = document.querySelectorAll("#admin-tabs .filtro[data-tab]"),
      paneles = document.querySelectorAll(".tab");
    if (!tabName) return;
    if (tabName === "usuarios") {
      const usuario = API.getUsuarioActual();
      const esAdmin = String(usuario?.rol || "").trim().toLowerCase() === "admin" && usuario?.activo !== false;
      if (!esAdmin) return;
    }
    botones.forEach((btn) =>
      btn.classList.toggle("activo", btn.dataset.tab === tabName),
    );
    paneles.forEach((panel) =>
      panel.classList.toggle("activo", panel.id === `tab-${tabName}`),
    );
    if (tabName === "perfil" && typeof window.cargarPerfilAdmin === "function")
      window.cargarPerfilAdmin();
    document.dispatchEvent(new CustomEvent("elbarrio:admin-tab-change", { detail: { tab: tabName } }));
    if (tabName === "desempeno" || tabName === "mis-estadisticas") requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    console.log(`📑 Pestaña admin activa: ${tabName}`);
  }
  function instalar() {
    const contenedor = document.getElementById("admin-tabs");
    if (!contenedor) return false;
    contenedor.addEventListener("click", (event) => {
      const boton = event.target.closest(".filtro[data-tab]");
      if (!boton || !contenedor.contains(boton)) return;
      event.preventDefault();
      activarPestana(boton.dataset.tab);
    });
    const inicial = contenedor.querySelector(".filtro.activo[data-tab]");
    if (inicial) activarPestana(inicial.dataset.tab);
    resaltarCrearAvisoTrasLogin();
    console.log("✅ Navegación de pestañas admin instalada.");
    return true;
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", instalar, { once: true });
  else instalar();
})();

/* Actualización local de la fila: evita recargar la página o reconstruir toda la tabla. */
function animarCambioAdmin(elemento) {
  if (!elemento) return;
  elemento.classList.remove("eb-record-update");
  void elemento.offsetWidth;
  elemento.classList.add("eb-record-update");
  setTimeout(() => elemento.classList.remove("eb-record-update"), 850);
}

function actualizarFilaAvisoAdmin(aviso) {
  if (!aviso?.id) return false;
  const fila = Array.from(document.querySelectorAll("#tabla-avisos-cuerpo tr[data-id]"))
    .find((nodo) => String(nodo.dataset.id) === String(aviso.id));
  if (!fila) return false;

  const imagen = fila.querySelector('td[data-label="Imagen"]');
  if (imagen && Object.prototype.hasOwnProperty.call(aviso, "imagen_url")) {
    if (aviso.imagen_url) {
      const img = document.createElement("img");
      img.src = aviso.imagen_url;
      img.alt = "Imagen del aviso";
      img.loading = "lazy";
      img.style.cssText = "width:40px;height:40px;object-fit:cover;border-radius:4px;";
      img.onerror = () => { img.style.display = "none"; };
      imagen.replaceChildren(img);
    } else {
      imagen.textContent = "📷";
    }
  }

  const titulo = fila.querySelector('td[data-label="Título"] strong');
  if (titulo && Object.prototype.hasOwnProperty.call(aviso, "titulo")) {
    titulo.textContent = aviso.titulo || "Sin título";
  }

  const celdaTitulo = fila.querySelector('td[data-label="Título"]');
  if (celdaTitulo && Object.prototype.hasOwnProperty.call(aviso, "video_url")) {
    let video = Array.from(celdaTitulo.querySelectorAll("small"))
      .find((nodo) => nodo.textContent.includes("Video"));
    if (aviso.video_url && !video) {
      video = document.createElement("small");
      video.textContent = "🎥 Video";
      celdaTitulo.appendChild(video);
    } else if (!aviso.video_url && video) {
      video.remove();
    }
  }

  const esActivo = (valor) => valor === true || valor === "TRUE" || valor === "true" || valor === 1 || valor === "1";
  const idSeguro = JSON.stringify(String(aviso.id));
  const urgente = Object.prototype.hasOwnProperty.call(aviso, "urgente") ? esActivo(aviso.urgente) : null;
  const destacado = Object.prototype.hasOwnProperty.call(aviso, "destacado") ? esActivo(aviso.destacado) : null;

  const botonUrgente = Array.from(fila.querySelectorAll("button"))
    .find((boton) => (boton.getAttribute("onclick") || "").includes("cambiarUrgente("));
  if (botonUrgente && urgente !== null) {
    const etiqueta = urgente ? "Quitar urgente" : "Marcar urgente";
    botonUrgente.classList.toggle("accion-activa", urgente);
    botonUrgente.title = etiqueta;
    botonUrgente.setAttribute("aria-label", etiqueta);
    botonUrgente.setAttribute("onclick", "event.stopPropagation(); cambiarUrgente(" + idSeguro + ", " + (!urgente) + ")");
  }

  const botonDestacado = Array.from(fila.querySelectorAll("button"))
    .find((boton) => (boton.getAttribute("onclick") || "").includes("cambiarDestacado("));
  if (botonDestacado && destacado !== null) {
    const etiqueta = destacado ? "Quitar destacado" : "Destacar aviso";
    botonDestacado.classList.toggle("accion-activa", destacado);
    botonDestacado.title = etiqueta;
    botonDestacado.setAttribute("aria-label", etiqueta);
    botonDestacado.setAttribute("onclick", "event.stopPropagation(); cambiarDestacado(" + idSeguro + ", " + (!destacado) + ")");
  }

  animarCambioAdmin(fila);
  return true;
}

(function inicializarCreacionAviso() {
  const categoriasPublicables = [
    ["urgente","⚠️ URGENTE"],["escuelas","🏫 ESCUELAS"],["servicios","🛠️ SERVICIOS"],
    ["comercios","🛒 COMERCIOS"],["eventos","📅 EVENTOS"],["gobierno","🏛️ GOBIERNO"],["varios","📢 VARIOS"]
  ];
  async function obtenerPermisosPublicacion() {
    const client=await window.obtenerSupabaseClient();
    const {data:auth,error:authError}=await client.auth.getUser();
    if(authError||!auth?.user?.id) throw new Error("Inicia sesión para publicar.");
    const {data:user,error}=await client.from("usuarios").select("id,rol,categorias,activo").eq("id",auth.user.id).single();
    if(error) throw error;
    if(user.activo===false) throw new Error("Tu cuenta está inactiva. No puedes publicar.");
    if(user.rol==="admin") return {admin:true,permitidas:categoriasPublicables.map(x=>x[0])};
    let raw=Array.isArray(user.categorias)?user.categorias:String(user.categorias||"varios").split(",");
    raw=raw.map(x=>String(x).trim().toLowerCase()).filter(Boolean);
    // "todas" fue el valor histórico predeterminado. Para cuentas normales equivale a Varios.
    if(raw.includes("todas")||!raw.length) raw=["varios"];
    const validas=categoriasPublicables.map(x=>x[0]);
    const permitidas=raw.filter(x=>validas.includes(x));
    if(!permitidas.length) permitidas.push("varios");
    return {admin:false,permitidas};
  }
  async function configurarSelectorCategoria() {
    const select=document.getElementById("categoria"), campo=document.getElementById("campo-categoria-publicacion");
    if(!select) return;
    try {
      const permisos=await obtenerPermisosPublicacion();
      select.replaceChildren();
      categoriasPublicables.filter(([key])=>permisos.permitidas.includes(key)).forEach(([key,label])=>{
        const option=document.createElement("option"); option.value=key; option.textContent=label; select.appendChild(option);
      });
      select.value=permisos.admin?"varios":(permisos.permitidas.includes("varios")?"varios":permisos.permitidas[0]);
      if(campo) campo.style.display="";
    } catch(error) {
      select.replaceChildren();
      const option=document.createElement("option"); option.value="varios"; option.textContent="📢 VARIOS"; select.appendChild(option);
      select.disabled=true;
      console.warn("No se pudieron cargar permisos de publicación:",error);
    }
  }
  const valor = (id) => {
    const e = document.getElementById(id);
    return e ? String(e.value || "").trim() : "";
  };
  async function crearAviso(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (window.__elBarrioSubidaNuevaEnCurso) {
      return notificarAdmin("Espera a que termine la carga de multimedia antes de publicar.");
    }
    const titulo = valor("titulo"),
      contenido = valor("contenido");
    let categoria=valor("categoria")||"varios";
    if (!titulo) return notificarAdmin("❌ El título del aviso es obligatorio.");
    if (!contenido) return notificarAdmin("❌ La descripción del aviso es obligatoria.");
    const datos = {
      titulo,
      contenido,
      categoria,
      ubicacion: valor("ubicacion"),
      contacto: valor("contacto"),
      destacado: false,
      status: "activo",
    };
    const fechaEvento = valor("fecha_evento");
    if (fechaEvento) datos.fecha_evento = fechaEvento;
    const imagenUrl = valor("imagen_url");
    if (imagenUrl) datos.imagen_url = imagenUrl;
    const videoUrl = valor("video_url");
    if (videoUrl) datos.video_url = videoUrl;
    try {
      const permisos=await obtenerPermisosPublicacion();
      if(!permisos.permitidas.includes(categoria)) throw new Error("No tienes autorización para publicar en esa categoría.");
      const apiKey = localStorage.getItem("api_key"),
        usuario = API.getUsuarioActual();
      if (!apiKey || !usuario?.id)
        throw new Error(
          "Sesión de usuario no disponible. Vuelve a iniciar sesión.",
        );
      const resultado = await API.peticion(
        "CREAR",
        { coleccion: "AVISOS", datos },
        apiKey,
      );
      if (!resultado?.success)
        throw new Error(
          resultado?.error || "Supabase rechazó la creación del aviso.",
        );
      console.log("✅ CREAR AVISO: registro creado:", resultado.data);
      // El aviso ya quedó guardado: sus archivos dejan de ser provisionales.
      window.__elBarrioMultimediaPendienteNuevo = [];
      const nuevoAviso = resultado.data;
      if (nuevoAviso?.id && Array.isArray(todosLosAvisos)) {
        const existente = todosLosAvisos.findIndex((aviso) => String(aviso.id) === String(nuevoAviso.id));
        if (existente >= 0) todosLosAvisos[existente] = { ...todosLosAvisos[existente], ...nuevoAviso };
        else todosLosAvisos.unshift(nuevoAviso);
        if (typeof renderizarTablaAvisos === "function") renderizarTablaAvisos();
      } else if (typeof cargarAvisosParaAdmin === "function") {
        await cargarAvisosParaAdmin();
      }
      const form = document.getElementById("form-aviso");
      if (form) form.reset();
      notificarAdmin("✅ Aviso publicado correctamente");
    } catch (error) {
      console.error("❌ CREAR AVISO: error:", error);
      notificarAdmin("❌ No se pudo publicar el aviso: " + (error?.message || error));
    }
  }
  function instalar() {
    const form = document.getElementById("form-aviso");
    if (!form) return false;
    form.addEventListener("submit", crearAviso, true);
    configurarSelectorCategoria();
    console.log("✅ CREAR AVISO: handler Supabase instalado en #form-aviso.");
    return true;
  }
  function intentar() {
    if (instalar()) return;
    setTimeout(instalar, 500);
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", intentar, { once: true });
  else intentar();
})();

(function inicializarEdicionAviso() {
  function instalar() {
    const original = document.getElementById("form-editar");
    if (!original || original.dataset.supabaseEditReady === "1")
      return !!original;
    const form = original.cloneNode(true);
    form.removeAttribute("onsubmit");
    form.dataset.supabaseEditReady = "1";
    original.replaceWith(form);
    form.addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        const obtener = (id) => document.getElementById(id),
          valor = (id) => {
            const el = obtener(id);
            return el ? String(el.value || "").trim() : "";
          },
          id = valor("edit-id");
        if (window.__elBarrioSubidaEdicionEnCurso) {
          return notificarAdmin("Espera a que termine la carga de multimedia antes de guardar.", "error");
        }
        if (!id) return notificarAdmin("❌ No se encontró el ID del aviso.");
        const avisoAnterior = Array.isArray(todosLosAvisos)
          ? todosLosAvisos.find((aviso) => String(aviso.id) === String(id))
          : null;
        const datos = {
          titulo: valor("edit-titulo"),
          contenido: valor("edit-contenido"),
          ubicacion: valor("edit-ubicacion"),
          contacto: valor("edit-contacto"),
          imagen_url: valor("edit-imagen_url"),
          video_url: valor("edit-video_url"),
        };
        const fecha = valor("edit-fecha_evento");
        if (fecha) datos.fecha_evento = fecha.split("T")[0];
        const chkUrgente = obtener("edit-urgente");
        const chkDestacado = obtener("edit-destacado");
        if (chkUrgente) datos.urgente = !!chkUrgente.checked;
        if (chkDestacado) datos.destacado = !!chkDestacado.checked;
        try {
          const apiKey = localStorage.getItem("api_key");
          console.log("✏️ ACTUALIZAR AVISO: enviando:", { id, datos });
          const resultado = await API.peticion(
            "ACTUALIZAR",
            { coleccion: "AVISOS", id, datos },
            apiKey,
          );
          if (!resultado?.success)
            throw new Error(
              resultado?.error || "No se pudo actualizar el aviso.",
            );
          const actualizado = resultado.data || { id, ...datos };
          const urlsNuevas = [datos.imagen_url, datos.video_url].filter(Boolean);
          const urlsAnteriores = [avisoAnterior?.imagen_url, avisoAnterior?.video_url]
            .filter((url) => url && !urlsNuevas.includes(url));
          const indice = Array.isArray(todosLosAvisos)
            ? todosLosAvisos.findIndex((aviso) => String(aviso.id) === String(id))
            : -1;
          if (indice >= 0) {
            todosLosAvisos[indice] = { ...todosLosAvisos[indice], ...actualizado };
          }

          // La nueva multimedia ya quedó vinculada al aviso. Los archivos anteriores
          // solo se retiran después de confirmar que dejaron de estar referenciados.
          window.__elBarrioMultimediaPendienteEdicion = [];
          let advertenciaLimpieza = "";
          if (urlsAnteriores.length && typeof API.eliminarMultimediaDesvinculada === "function") {
            try {
              await API.eliminarMultimediaDesvinculada(urlsAnteriores);
            } catch (errorLimpieza) {
              console.warn("Aviso actualizado; no se pudo retirar toda la multimedia sustituida:", errorLimpieza);
              advertenciaLimpieza = " El archivo anterior quedó pendiente de limpieza.";
            }
          }

          actualizarFilaAvisoAdmin(actualizado);
          const modal = document.getElementById("modal-editar");
          if (modal) modal.style.display = "none";
          notificarAdmin(advertenciaLimpieza
            ? "✅ Aviso actualizado." + advertenciaLimpieza
            : "✅ Aviso actualizado correctamente");
        } catch (error) {
          console.error("❌ ACTUALIZAR AVISO:", error);
          notificarAdmin("❌ Error al actualizar: " + (error?.message || error));
        }
      },
      true,
    );
    console.log(
      "✅ EDICIÓN AVISO: formulario legacy aislado y handler Supabase instalado.",
    );
    return true;
  }
  function intentar() {
    if (instalar()) return;
    setTimeout(instalar, 1000);
  }
  setTimeout(intentar, 0);
})();

(function ocultarAvisosEliminadosAdmin() {
  let instalado = false,
    intentos = 0;
  function instalarFiltro() {
    if (instalado) return true;
    if (typeof window.renderizarTablaAvisos !== "function") {
      intentos++;
      if (intentos >= 100) {
        console.warn("⚠️ No se pudo instalar el filtro de avisos eliminados.");
        return true;
      }
      return false;
    }
    const original = window.renderizarTablaAvisos;
    window.renderizarTablaAvisos = function () {
      if (!Array.isArray(todosLosAvisos)) {
        return original.apply(this, arguments);
      }

      const avisosCompletos = todosLosAvisos;
      const avisosVisibles = avisosCompletos.filter(
        (a) => a?.status !== "eliminado",
      );

      todosLosAvisos = avisosVisibles;

      try {
        return original.apply(this, arguments);
      } finally {
        todosLosAvisos = avisosCompletos;
      }
    };
    instalado = true;
    return true;
  }
  const timer = setInterval(() => {
    if (instalarFiltro()) clearInterval(timer);
  }, 100);
  setTimeout(() => clearInterval(timer), 10000);
})();

(function aislarEstilosAdmin() {
  function instalar() {
    document.querySelectorAll('link[rel="stylesheet"]').forEach((hoja) => {
      const href = hoja.getAttribute("href") || "";
      if (href === "/css/index2.css" || href.endsWith("/css/index2.css"))
        hoja.remove();
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", instalar, { once: true });
  else instalar();
})();

// ==============================================================
// MÉTRICAS DEL DASHBOARD ADMIN
// Un único sistema de datos, sin paneles estadísticos duplicados.
// ==============================================================
(function inicializarMetricasAdmin() {
  if (window.__ELBARRIO_METRICAS_ADMIN_INICIADAS__) return;
  window.__ELBARRIO_METRICAS_ADMIN_INICIADAS__ = true;
  let timer = null;
  let ultimoDatos = null;
  let cargando = false;
  let sesionAdminLista = false;
  const DIAS = 30;

  async function asegurarSesionAdmin() {
    if (sesionAdminLista) return true;
    if (!window.Auth || typeof window.Auth.requireAuth !== "function")
      throw new Error("Sistema de autenticación no disponible.");
    const usuario = await window.Auth.requireAuth();
    if (!usuario?.id) throw new Error("Sesión de administrador no disponible.");
    sesionAdminLista = true;
    console.log(
      "🔐 Sesión admin confirmada antes de cargar métricas:",
      usuario.id,
    );
    return true;
  }
  const numero = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const formatear = (v) => numero(v).toLocaleString("es-MX");
  const escapar = (v) => {
    const d = document.createElement("div");
    d.textContent = v == null ? "" : String(v);
    return d.innerHTML;
  };

  function actualizar(id, v) {
    const e = document.getElementById(id);
    if (e) e.textContent = formatear(v);
  }
  const EL_BARRIO_DATE_PARTS = new Intl.DateTimeFormat("en-CA", {
    timeZone: EL_BARRIO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  function fechas30() {
    const partes = EL_BARRIO_DATE_PARTS.format(new Date()).split("-").map(Number);
    const hoy = new Date(Date.UTC(partes[0], partes[1] - 1, partes[2]));
    const r = [];
    for (let i = DIAS - 1; i >= 0; i--) {
      const d = new Date(hoy);
      d.setUTCDate(hoy.getUTCDate() - i);
      r.push(d);
    }
    return r;
  }

  function clave(d) {
    return EL_BARRIO_DATE_PARTS.format(d);
  }

  function etiqueta(d) {
    return d.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      timeZone: "UTC",
    });
  }

  function canvasSize(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect(),
      ratio = window.devicePixelRatio || 1,
      w = Math.max(320, Math.floor(rect.width || 700)),
      h = 200;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { ctx, w, h };
  }
  function lineChart(canvas, labels, values) {
    const size = canvasSize(canvas);
    if (!size) return;
    const { ctx, w, h } = size;
    ctx.clearRect(0, 0, w, h);
    const pad = { l: 42, r: 18, t: 20, b: 38 },
      cw = w - pad.l - pad.r,
      ch = h - pad.t - pad.b,
      maxValor = Math.max(0, ...values),
      steps = Math.max(1, Math.min(4, maxValor)),
      step = maxValor <= 4 ? 1 : Math.ceil(maxValor / 4),
      max = Math.max(1, step * steps);
    ctx.font = "11px system-ui";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= steps; i++) {
      const y = pad.t + ch - (ch * i) / steps,
        v = step * i;
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillStyle = "#888";
      ctx.fillText(v.toLocaleString("es-MX"), pad.l - 7, y);
    }
    const pts = values.map((v, i) => {
      const x =
          pad.l +
          (labels.length === 1 ? cw / 2 : (cw * i) / (labels.length - 1)),
        y = pad.t + ch - (v / max) * ch;
      return { x, y };
    });
    ctx.strokeStyle = "#f5b042";
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    pts.forEach((p) => {
      ctx.fillStyle = "#f5b042";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#888";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    labels.forEach((l, i) => {
      if (i % 5 === 0 || i === labels.length - 1) {
        const x =
          pad.l +
          (labels.length === 1 ? cw / 2 : (cw * i) / (labels.length - 1));
        ctx.fillText(l, x, h - pad.b + 9);
      }
    });
  }

  function renderCategorias(categorias) {
    const panel = document.getElementById("chartCategorias");
    const cont = document.getElementById("chartBars");
    const mini = document.getElementById("chartStatsMini");
    if (!panel || !cont) return;
    const filas = Array.isArray(categorias) ? categorias : [];
    const max = Math.max(1, ...filas.map(x => numero(x.total)));
    cont.innerHTML = filas.map(x => {
      const nombre = escapar(x.categoria || "Sin categoría");
      const cantidad = numero(x.total);
      return `<div class="bar-item"><span class="bar-label">${nombre}</span><div class="bar-container"><div class="bar-fill" style="width:${(cantidad / max) * 100}%">${cantidad}</div></div><span class="bar-count">${cantidad}</span></div>`;
    }).join("");
    panel.style.display = "block";
    if (mini) mini.textContent = `${filas.length} categorías con publicaciones activas`;
    actualizar("totalCategorias", filas.length);
  }

  function renderDiarios(series) {
    const datos = series || {};
    const labelsCrudos = Array.isArray(datos.labels) ? datos.labels : [];
    const labels = labelsCrudos.map(valor => {
      const partes = String(valor).split("-");
      return partes.length === 3 ? partes[2] + "/" + partes[1] : String(valor);
    });
    const usuarios = Array.isArray(datos.usuarios) ? datos.usuarios.map(numero) : [];
    const publicaciones = Array.isArray(datos.publicaciones) ? datos.publicaciones.map(numero) : [];
    const sesiones = Array.isArray(datos.sesiones) ? datos.sesiones.map(numero) : [];
    const paginas = Array.isArray(datos.paginas_vistas) ? datos.paginas_vistas.map(numero) : [];
    const panelU = document.getElementById("chartUsuariosDiarios");
    const panelA = document.getElementById("chartAvisosDiarios");
    if (panelU) {
      panelU.style.display = "block";
      lineChart(document.getElementById("chartUsuariosCanvas"), labels, usuarios);
      const s = document.getElementById("usuariosStats");
      if (s) s.textContent = `Total en periodo: ${formatear(usuarios.reduce((a,b) => a+b,0))}`;
    }
    if (panelA) {
      panelA.style.display = "block";
      lineChart(document.getElementById("chartAvisosCanvas"), labels, publicaciones);
      const s = document.getElementById("avisosStats");
      if (s) s.textContent = `Total en periodo: ${formatear(publicaciones.reduce((a,b) => a+b,0))}`;
    }
    const conexiones = document.getElementById("chartConexionesDiarias");
    if (conexiones) {
      conexiones.style.display = "block";
      lineChart(document.getElementById("chartConexionesCanvas"), labels, sesiones);
      const s = document.getElementById("conexionesStats");
      if (s) s.textContent = `Sesiones: ${formatear(sesiones.reduce((a,b) => a+b,0))} · páginas vistas: ${formatear(paginas.reduce((a,b) => a+b,0))}`;
    }
  }

  function renderOnlineUsers(total) {
    const panel = document.getElementById("chartOnline");
    const lista = document.getElementById("onlineUsersList");
    const badge = document.getElementById("onlineCount");
    if (!panel || !lista || !badge) return;
    const cantidad = numero(total);
    panel.style.display = "block";
    badge.textContent = `${formatear(cantidad)} ${cantidad === 1 ? "conectado" : "conectados"}`;
    if (lista.dataset.mensajesDirectos !== "1") {
      lista.textContent = cantidad
        ? "Inicia sesión para consultar y contactar a los usuarios conectados."
        : "No se detectan sesiones activas en los últimos 2 minutos.";
    }
  }

  function actualizarResumen(totalUsuarios, avisosPeriodo, usuariosPeriodo) {
    const resumen = document.getElementById("statsSummary");
    if (!resumen) return;
    resumen.style.display = "flex";
    const promU = document.getElementById("promUsuarios"),
      promA = document.getElementById("promAvisos"),
      totalU = document.getElementById("totalUsuarios");
    if (promU) promU.textContent = (numero(usuariosPeriodo) / DIAS).toFixed(1);
    if (promA) promA.textContent = (avisosPeriodo / DIAS).toFixed(1);
    if (totalU) totalU.textContent = formatear(totalUsuarios);
  }

  async function cargar() {
    const footer = document.querySelector(".dashboard-footer");
    if (!footer || typeof getSupabaseClient !== "function" || cargando) return;
    try {
      await asegurarSesionAdmin();
    } catch (error) {
      console.error("No hay sesión lista para consultar métricas:", error);
      const badge = document.getElementById("onlineCount");
      if (badge) badge.textContent = "No disponible";
      return;
    }
    cargando = true;
    try {
      const metricas = await window.obtenerMetricasDashboard({ force: true });
      const global = metricas.global || {};
      const series = metricas.series || {};
      const categorias = Array.isArray(metricas.categorias) ? metricas.categorias : [];
      const roleBadge = document.getElementById("userRoleBadge");
      if (roleBadge) roleBadge.textContent = ["admin","administrador"].includes(String(metricas.role || "usuario").toLowerCase()) ? "Administrador" : "Usuario";
      const totalUsuarios = numero(global.usuarios_registrados);
      const totalAvisos = numero(global.publicaciones_totales);
      const activos = numero(global.publicaciones_activas);
      const pendientes = numero(global.publicaciones_pendientes);
      const vistasPublicaciones = numero(global.vistas_publicaciones_acumuladas);
      const interacciones = numero(global.likes) + numero(global.dislikes) + numero(global.comentarios);
      const totalSesiones = numero(global.sesiones_hoy);
      const paginasHoy = numero(global.paginas_vistas_hoy);
      const publicacionesPeriodo = (series.publicaciones || []).reduce((s,v) => s + numero(v), 0);
      const registrosPeriodo = (series.usuarios || []).reduce((s,v) => s + numero(v), 0);

      actualizar("totalAvisos", totalAvisos);
      actualizar("avisosActivos", activos);
      actualizar("avisosPendientes", pendientes);
      actualizar("totalVisitas", vistasPublicaciones);
      actualizar("totalInteracciones", interacciones);
      actualizar("totalUsuarios", totalUsuarios);
      actualizar("totalUsuariosCard", totalUsuarios);
      actualizar("totalSesionesHoy", totalSesiones);
      actualizar("totalPaginasHoy", paginasHoy);
      const pendientesCard = document.getElementById("pendingCard");
      if (pendientesCard) pendientesCard.style.display = pendientes > 0 ? "flex" : "none";

      const cards = document.querySelectorAll(".dashboard-footer .stat-card");
      cards.forEach(card => {
        const title = card.querySelector("h4");
        const label = card.querySelector(".stat-label");
        if (!title) return;
        const value = title.textContent.trim().toLowerCase();
        if (value === "total visitas" || value === "alcance") {
          title.textContent = "Vistas de publicaciones";
          if (label) label.textContent = "contador acumulado de avisos";
        }
        if (value === "interacciones" || value === "votos registrados") {
          title.textContent = "Interacciones";
          if (label) label.textContent = "likes + dislikes + comentarios";
        }
      });

      renderCategorias(categorias);
      renderDiarios(series);
      renderOnlineUsers(global.usuarios_conectados);
      actualizarResumen(totalUsuarios, publicacionesPeriodo, registrosPeriodo);
      ultimoDatos = { series, categorias };
      const fecha = document.getElementById("fechaActual");
      if (fecha) {
        const corte = metricas.generated_at ? new Date(metricas.generated_at) : new Date();
        fecha.textContent = "Actualizado " + corte.toLocaleTimeString("es-MX", {
          hour: "2-digit", minute: "2-digit", timeZone: EL_BARRIO_TIME_ZONE
        });
      }
      console.log("Métricas unificadas actualizadas:", {
        totalUsuarios, totalAvisos, activos, pendientes, vistasPublicaciones,
        interacciones, totalSesiones, paginasHoy, conectados: numero(global.usuarios_conectados)
      });
    } catch (error) {
      console.error("No se pudieron cargar las métricas unificadas:", error);
      const badge = document.getElementById("onlineCount");
      if (badge) badge.textContent = "No disponible";
      ["totalAvisos","avisosActivos","avisosPendientes","totalVisitas","totalInteracciones","totalUsuarios","totalUsuariosCard","totalSesionesHoy","totalPaginasHoy","totalCategorias","promUsuarios","promAvisos"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = "No disponible";
      });
      ["usuariosStats","avisosStats","conexionesStats","chartStatsMini"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = "No disponible";
      });
      const fechaEstado = document.getElementById("fechaActual");
      if (fechaEstado) fechaEstado.textContent = "No se pudo actualizar la medición";
    } finally {
      cargando = false;
    }
  }

  function observar() {
    const contenedor = document.getElementById("tab-desempeno");
    if (!contenedor) return;
    const iniciar = () => {
      if (!contenedor.querySelector(".dashboard-footer")) return;
      if (!timer) timer = setInterval(cargar, 30000);
      cargar();
    };
    const obs = new MutationObserver(() => {
      if (contenedor.querySelector(".dashboard-footer")) {
        obs.disconnect();
        iniciar();
      }
    });
    obs.observe(contenedor, { childList: true, subtree: true });
    iniciar();
    window.addEventListener("resize", () => {
      if (!ultimoDatos) return;
      renderDiarios(ultimoDatos.series);
      renderCategorias(ultimoDatos.categorias);
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", observar, { once: true });
  else observar();
})();

// ===== JAVASCRIPT MIGRADO DESDE admin.html =====
// ==================== CONTROL DE ACCESO ====================
(function verificarAcceso() {
  const usuario = API.getUsuarioActual();
  const apiKey = localStorage.getItem("api_key");

  if (!usuario || !apiKey) {
    console.warn("🔒 Acceso denegado: No hay sesión activa");
    window.location.href = "/login.html?redirect=admin.html";
    return;
  }

  const esAdmin = String(usuario.rol || "").trim().toLowerCase() === "admin" && usuario.activo !== false;
  console.log(`✅ Acceso concedido como: ${usuario.rol} - ${usuario.email}`);

  const etiquetaPublicaciones = document.querySelector('#admin-tabs [data-tab="lista"] .filtro-label');
  const tabUsuarios = document.getElementById("tab-usuarios-btn");
  const tabNewsletter = document.getElementById("newsletter-admin-link");

  if (tabUsuarios) {
    tabUsuarios.hidden = !esAdmin;
    tabUsuarios.style.display = esAdmin ? "inline-flex" : "none";
  }
  if (tabNewsletter) {
    tabNewsletter.hidden = !esAdmin;
    tabNewsletter.style.display = esAdmin ? "inline-flex" : "none";
  }

  if (etiquetaPublicaciones) etiquetaPublicaciones.textContent = esAdmin ? "Publicaciones" : "Mis Publicaciones";
  console.log(esAdmin
    ? "👥 Pestañas Usuarios y Newsletter visibles para admin"
    : "👤 Usuario normal: pestañas administrativas restringidas");
})();

document.addEventListener("DOMContentLoaded", function () {
  const modal = document.getElementById("modal-editar");
  const cerrarBtn = document.getElementById("cerrar-modal");
  const cancelarBtn = document.getElementById("cancelar-editar");
  const form = document.getElementById("form-editar");

  const cerrarModalEdicion = async () => {
    if (window.__elBarrioSubidaEdicionEnCurso) {
      notificarAdmin("Espera a que termine la carga de multimedia antes de cerrar la edición.", "error");
      return;
    }
    const limpio = await limpiarMultimediaPendienteEdicion();
    if (modal) modal.style.display = "none";
    if (!limpio) {
      notificarAdmin("La edición se cerró, pero quedó multimedia provisional pendiente de limpieza.", "error");
    }
  };

  if (cerrarBtn) cerrarBtn.onclick = cerrarModalEdicion;
  if (cancelarBtn) cancelarBtn.onclick = cerrarModalEdicion;

  if (modal) {
    modal.onclick = function (e) {
      if (e.target === modal) cerrarModalEdicion();
    };
  }

  if (form) {
    form.onsubmit = async function (e) {
      e.preventDefault();
      const id = document.getElementById("edit-id").value;
      const datos = {
        titulo: document.getElementById("edit-titulo").value,
        contenido: document.getElementById("edit-contenido").value,
        ubicacion: document.getElementById("edit-ubicacion").value,
        contacto: document.getElementById("edit-contacto").value,
        fecha_evento: document.getElementById("edit-fecha_evento").value,
        imagen_url: document.getElementById("edit-imagen_url").value,
        video_url: document.getElementById("edit-video_url").value,
      };

      // Solo el administrador puede cambiar las banderas de urgencia y destacado.
      const usuarioActual = API.getUsuarioActual();
      if (usuarioActual?.rol === "admin") {
        datos.urgente = document.getElementById("edit-urgente").checked;
        datos.destacado = document.getElementById("edit-destacado").checked;
      }

      try {
        const apiKey = localStorage.getItem("api_key");
        const resultado = await API.peticion(
          "ACTUALIZAR",
          {
            coleccion: "AVISOS",
            id: id,
            datos: datos,
          },
          apiKey,
        );

        if (resultado && resultado.success) {
          const actualizado = resultado.data || { id, ...datos };
          const indice = Array.isArray(todosLosAvisos)
            ? todosLosAvisos.findIndex((aviso) => String(aviso.id) === String(id))
            : -1;
          if (indice >= 0) todosLosAvisos[indice] = { ...todosLosAvisos[indice], ...actualizado };
          actualizarFilaAvisoAdmin(actualizado);
          notificarAdmin("✅ Aviso actualizado correctamente");
          modal.style.display = "none";
        } else {
          notificarAdmin("❌ Error: " + (resultado.error || "No se pudo actualizar"));
        }
      } catch (error) {
        notificarAdmin("❌ Error: " + error.message);
      }
    };
  }
});

// ==================== ADMINISTRACIÓN - CONEXIÓN REAL CON TU API ====================
let todosLosAvisos = [];
let filtroCategoriaActual = "todos";
let filtroStatusActual = "todos";

function escapeHTML(str) {
  if (!str) return "";
  return String(str).replace(/[&<>]/g, function (m) {
    if (m === "&") return "&amp;";
    if (m === "<") return "&lt;";
    if (m === ">") return "&gt;";
    return m;
  });
}

function getCategoriaIcono(categoria) {
  const iconos = {
    urgente: "🚨",
    escuelas: "🏫",
    servicios: "🛠️",
    comercios: "🛒",
    eventos: "📅",
    gobierno: "🏛️",
    varios: "📢",
  };
  return iconos[categoria] || "📢";
}

async function cargarAvisosParaAdmin() {
  const tbody = document.getElementById("tabla-avisos-cuerpo");
  if (tbody)
    tbody.innerHTML =
      '<tr><td colspan="5" style="text-align: center; padding: 15px;">🔄 Cargando avisos...</td></tr>';
  try {
    const apiKey = localStorage.getItem("api_key");
    const usuario = API.getUsuarioActual();
    if (!apiKey || !usuario) {
      if (tbody)
        tbody.innerHTML =
          '<tr><td colspan="5" style="text-align: center; padding: 15px; color: #ff8c42;">⚠️ Necesitas iniciar sesión</td></tr>';
      return;
    }
    console.log(`👤 Usuario logueado: ${usuario.rol} - ${usuario.email}`);
    let respuesta;
    if (usuario.rol === "admin") {
      respuesta = await API.peticion("LISTAR_TODOS_AVISOS", {}, apiKey);
      console.log("📡 Respuesta API:", respuesta);
      console.log("📦 Datos:", respuesta?.data);
      console.log("📦 Datos.datos:", respuesta?.data?.datos);
      if (!respuesta || !respuesta.success)
        respuesta = await API.peticion(
          "LISTAR_MIS_AVISOS",
          { limite: 1000 },
          apiKey,
        );
    } else {
      respuesta = await API.peticion("LISTAR_MIS_AVISOS", {}, apiKey);
    }
    console.log("📡 Respuesta de la API:", respuesta);
    let avisos = [];
    if (respuesta && respuesta.success) {
      if (
        respuesta.data &&
        respuesta.data.datos &&
        Array.isArray(respuesta.data.datos)
      )
        avisos = respuesta.data.datos;
      else if (respuesta.data && Array.isArray(respuesta.data))
        avisos = respuesta.data;
      else if (respuesta.datos && Array.isArray(respuesta.datos))
        avisos = respuesta.datos;
    } else throw new Error(respuesta?.error || "Error al obtener avisos");
    if (!avisos || avisos.length === 0) {
      if (tbody)
        tbody.innerHTML =
          '<tr><td colspan="5" style="text-align: center; padding: 15px;">📭 No tienes avisos registrados aún</td></tr>';
      todosLosAvisos = [];
      return;
    }

    todosLosAvisos = avisos.map((aviso) => ({
      id: aviso.id,
      created_by: aviso.created_by || null,
      titulo: aviso.titulo || "Sin título",
      contenido: aviso.contenido || "",
      categoria: aviso.categoria || "varios",
      status: aviso.status || "pendiente",
      contacto: aviso.contacto || "",
      imagen_url: aviso.imagen_url || "",
      video_url: aviso.video_url || "",
      ubicacion: aviso.ubicacion || "",
      fecha_evento: aviso.fecha_evento || "",
      created_at: aviso.created_at,
      urgente:
        aviso.urgente === true ||
        aviso.urgente === "TRUE" ||
        aviso.urgente === 1 ||
        aviso.urgente === "true" ||
        aviso.urgente === "1",
      destacado:
        aviso.destacado === true ||
        aviso.destacado === "TRUE" ||
        aviso.destacado === 1 ||
        aviso.destacado === "true" ||
        aviso.destacado === "1",
      vistas: aviso.vistas || aviso.visitas || 0,
      comentarios_count:
        aviso.comentarios_count || aviso.total_comentarios || 0,
      votos_positivos:
        aviso.votos_positivos || aviso.likes || aviso.puntuacion_positiva || 0,
      votos_negativos:
        aviso.votos_negativos ||
        aviso.dislikes ||
        aviso.puntuacion_negativa ||
        0,
      nombre_autor:
        aviso.nombre_autor || aviso.autor_nombre || aviso.created_by_nombre,
      email: aviso.email || aviso.autor_email || aviso.created_by_email,
    }));

    // Los contadores de cada publicación se obtienen de la misma función usada por index y aviso.
    try {
      const client = await getSupabaseClient();
      const ids = todosLosAvisos
        .filter(aviso => aviso.status !== "eliminado")
        .map(aviso => aviso.id)
        .filter(Boolean);
      const resumenPorAviso = new Map();
      for (let i = 0; i < ids.length; i += 500) {
        const { data, error } = await client.rpc("obtener_resumen_interacciones_avisos", {
          p_aviso_ids: ids.slice(i, i + 500)
        });
        if (error) throw error;
        const resumen = typeof data === "string" ? JSON.parse(data) : (data || {});
        Object.entries(resumen).forEach(([id, valores]) => resumenPorAviso.set(String(id), valores));
      }
      todosLosAvisos = todosLosAvisos.map(aviso => {
        const resumen = resumenPorAviso.get(String(aviso.id));
        if (!resumen) return aviso;
        const likes = Number(resumen.likes || 0);
        const dislikes = Number(resumen.dislikes || 0);
        return {
          ...aviso,
          vistas: Number(resumen.vistas ?? aviso.vistas ?? 0),
          comentarios_count: Number(resumen.comentarios || 0),
          votos_positivos: likes,
          votos_negativos: dislikes
        };
      });
    } catch (errorEstadisticas) {
      console.error("No se pudieron confirmar las métricas de las publicaciones:", errorEstadisticas);
      todosLosAvisos = todosLosAvisos.map(aviso => ({
        ...aviso,
        metricas_disponibles: aviso.status === "eliminado" ? true : false
      }));
    }

    console.log(`✅ Cargados ${todosLosAvisos.length} avisos con estadísticas`);
    renderizarTablaAvisos();
    procesarAvisoSolicitado();
  } catch (error) {
    console.error("❌ Error:", error);
    if (tbody)
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 15px; color: red;">❌ ${error.message || "Error de conexión"}</td></tr>`;
  }
}

function procesarAvisoSolicitado() {
  const parametros = new URLSearchParams(window.location.search);
  const id = String(parametros.get("editar") || "").trim();
  if (!id) return;
  const aviso = todosLosAvisos.find((item) => String(item.id) === id);
  if (!aviso) notificarAdmin("No se encontró el aviso solicitado o no tienes acceso para editarlo.", "error");
  else if (typeof window.editarAviso === "function") window.editarAviso(id);
  else { notificarAdmin("El editor todavía no está disponible. Recarga el panel e inténtalo de nuevo.", "error"); return; }
  parametros.delete("editar");
  const query = parametros.toString();
  window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
}

function renderizarTablaAvisos() {
  const tbody = document.getElementById("tabla-avisos-cuerpo");
  if (!tbody) return;
  const usuario = API.getUsuarioActual();
  const esAdmin = usuario?.rol === "admin";
  const tabla = tbody.closest("table");
  if (tabla) tabla.classList.toggle("sin-acciones", !esAdmin);
  const esUrgente = (valor) => valor === true || valor === "TRUE" || valor === "true" || valor === 1 || valor === "1";
  let avisosFiltrados = [...todosLosAvisos];
  if (filtroStatusActual !== "todos")
    avisosFiltrados = avisosFiltrados.filter(
      (a) => a.status === filtroStatusActual,
    );
  if (avisosFiltrados.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="' + (esAdmin ? 5 : 4) + '" style="text-align: center; padding: 15px;">🔍 No hay avisos que coincidan con los filtros</td></tr>';
    return;
  }
  tbody.innerHTML = avisosFiltrados
    .map((aviso) => {
      const estado = aviso.status || "pendiente";
      const estadoTexto =
        estado === "activo"
          ? "🟢 Activo"
          : estado === "rechazado"
            ? "🔴 Rechazado"
            : "⏳ Pendiente";
      const nombreAutor =
        aviso.nombre_autor ||
        aviso.autor_nombre ||
        aviso.created_by_nombre ||
        "Usuario";
      const numeroEstadistica = (valor) => {
        const n = Number(valor);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      };
      const metricasOk = aviso.metricas_disponibles !== false;
      const vistas = metricasOk ? numeroEstadistica(aviso.vistas ?? aviso.visitas) : "—";
      const comentarios = metricasOk ? numeroEstadistica(aviso.comentarios_count ?? aviso.total_comentarios) : "—";
      const votosPos = metricasOk ? numeroEstadistica(aviso.votos_positivos ?? aviso.likes ?? aviso.puntuacion_positiva) : "—";
      const votosNeg = metricasOk ? numeroEstadistica(aviso.votos_negativos ?? aviso.dislikes ?? aviso.puntuacion_negativa) : "—";
      const totalInteracciones = metricasOk ? comentarios + votosPos + votosNeg : "—";
      let fechaFormateada = "Sin fecha";
      if (aviso.created_at) {
        try {
          fechaFormateada = new Date(aviso.created_at).toLocaleString("es-MX", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: EL_BARRIO_TIME_ZONE,
          });
        } catch (e) {
          fechaFormateada = aviso.created_at;
        }
      }
      return `<tr data-id="${aviso.id}" onclick="editarAviso('${aviso.id}')" title="Haz clic en la fila para editar este aviso">
            <td data-label="Imagen" style="text-align: center;">${aviso.imagen_url ? `<img src="${aviso.imagen_url}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px;" onerror="this.style.display='none'">` : "📷"}</td>
            <td data-label="Título"><strong>${escapeHTML(aviso.titulo || "Sin título")}</strong><br>
                <div style="font-size: 0.7rem; margin-top: 5px;"><span title="Vistas">🙉 ${vistas}</span><span style="margin-left: 8px;" title="Comentarios">💬 ${comentarios}</span><span style="margin-left: 8px;" title="Votos positivos">👍 ${votosPos}</span><span style="margin-left: 8px;" title="Votos negativos">👎 ${votosNeg}</span>${totalInteracciones > 0 ? `<span style="margin-left: 8px;" title="Interacciones (comentarios + votos)">📊 ${totalInteracciones}</span>` : ""}</div>
                <small style="display: block; margin-top: 4px;">📢 ${escapeHTML(String(aviso.categoria || aviso.category || "varios").toUpperCase())}</small>${aviso.video_url ? "<small>🎥 Video</small>" : ""}</td>
            <td data-label="Publicó"><strong>👤 ${escapeHTML(nombreAutor)}</strong><br><small>🕒 ${fechaFormateada}</small>${aviso.email ? `<br><small>📧 ${escapeHTML(aviso.email)}</small>` : ""}</td>
            <td data-label="Estado">${esAdmin ? `<select class="select-estado ${estado}" onclick="event.stopPropagation()" onchange="event.stopPropagation(); cambiarEstadoAviso('${aviso.id}', this.value)"><option value="pendiente" ${estado === "pendiente" ? "selected" : ""}>⏳ Pendiente</option><option value="activo" ${estado === "activo" ? "selected" : ""}>🟢 Activo</option><option value="rechazado" ${estado === "rechazado" ? "selected" : ""}>🔴 Rechazado</option></select>` : `<span class="badge-estado badge-${estado}">${estadoTexto}</span>`}</td>
            <td data-label="Acciones"><div class="acciones-botones">
                    ${
                      esAdmin
                        ? `<button type="button" class="accion-btn accion-icono ${esUrgente(aviso.urgente) ? "accion-activa" : ""}" title="${esUrgente(aviso.urgente) ? "Quitar urgente" : "Marcar urgente"}" aria-label="${esUrgente(aviso.urgente) ? "Quitar urgente" : "Marcar urgente"}" onclick="event.stopPropagation(); cambiarUrgente('${aviso.id}', ${!esUrgente(aviso.urgente)})">❗</button>
                        <button type="button" class="accion-btn accion-icono ${aviso.destacado ? "accion-activa" : ""}" title="${aviso.destacado ? "Quitar destacado" : "Destacar aviso"}" aria-label="${aviso.destacado ? "Quitar destacado" : "Destacar aviso"}" onclick="event.stopPropagation(); cambiarDestacado('${aviso.id}', ${!aviso.destacado})">⭐</button>
                        <button type="button" class="accion-btn accion-icono accion-eliminar" title="Eliminar aviso" aria-label="Eliminar aviso" onclick="event.stopPropagation(); eliminarAviso('${aviso.id}')">🗑️</button>`
                        : ""
                    }</div></td>
        </tr>`;
    })
    .join("");
}

window.cambiarEstadoAviso = async function (id, nuevoStatus) {
  try {
    const apiKey = localStorage.getItem("api_key");
    const usuario = API.getUsuarioActual();
    if (!apiKey || usuario?.rol !== "admin") {
      notificarAdmin("Solo administradores pueden cambiar el estado");
      return;
    }
    console.log(`Cambiando aviso ${id} a ${nuevoStatus}`);
    const resultado = await API.peticion(
      "ACTUALIZAR",
      { coleccion: "AVISOS", id: id, datos: { status: nuevoStatus } },
      apiKey,
    );
    console.log("Respuesta completa:", resultado);
    if (resultado && resultado.success) {
      const index = todosLosAvisos.findIndex((a) => a.id == id);
      if (index !== -1) todosLosAvisos[index].status = nuevoStatus;
      renderizarTablaAvisos();
      notificarAdmin(`✅ Estado actualizado a: ${nuevoStatus}`);
    } else
      notificarAdmin(
        "❌ La API respondió pero no actualizó: " +
          (resultado?.error || "Error desconocido"),
      );
  } catch (error) {
    console.error("Error detallado:", error);
    notificarAdmin("❌ Error: " + error.message);
  }
};

window.cambiarUrgente = async function (id, nuevoValor) {
  try {
    const apiKey = localStorage.getItem("api_key");
    const usuario = API.getUsuarioActual();
    if (!apiKey || usuario?.rol !== "admin") {
      notificarAdmin("Solo administradores pueden activar o desactivar urgente");
      return;
    }
const resultado = await API.peticion(
      "ACTUALIZAR",
      { coleccion: "AVISOS", id, datos: { urgente: nuevoValor } },
      apiKey,
    );
    if (!resultado?.success) throw new Error(resultado?.error || "No se pudo actualizar urgente");
    const valor = !!nuevoValor;
    const index = todosLosAvisos.findIndex((a) => a.id == id);
    if (index !== -1) todosLosAvisos[index].urgente = valor;
    const indexOriginal = avisosOriginales.findIndex((a) => a.id == id);
    if (indexOriginal !== -1) avisosOriginales[indexOriginal].urgente = valor;
    renderizarTablaAvisos();
    notificarAdmin(valor ? "⚠️ Aviso marcado como urgente" : "Se quitó la marca de urgente");
  } catch (error) {
    console.error("Error cambiando urgente:", error);
    notificarAdmin("❌ Error: " + error.message);
  }
};

window.cambiarDestacado = async function (id, nuevoValor) {
  try {
    const apiKey = localStorage.getItem("api_key");
    const usuario = API.getUsuarioActual();
    if (!apiKey || usuario?.rol !== "admin") {
      notificarAdmin("Solo administradores pueden destacar avisos");
      return;
    }
    const accion = nuevoValor ? "destacar" : "quitar el destacado";
    if (!(await confirmarAdmin(`¿Quieres ${accion} este aviso?`))) return;
    console.log(`⭐ Cambiando destacado del aviso ${id} a:`, nuevoValor);
    const resultado = await API.peticion(
      "ACTUALIZAR",
      { coleccion: "AVISOS", id: id, datos: { destacado: nuevoValor } },
      apiKey,
    );
    console.log("Respuesta ACTUALIZAR destacado:", resultado);
    if (resultado && resultado.success) {
      const index = todosLosAvisos.findIndex((a) => a.id == id);
      if (index !== -1) todosLosAvisos[index].destacado = nuevoValor;
      const indexOriginal = avisosOriginales.findIndex((a) => a.id == id);
      if (indexOriginal !== -1)
        avisosOriginales[indexOriginal].destacado = nuevoValor;
      renderizarTablaAvisos();
      notificarAdmin(
        nuevoValor
          ? "⭐ Aviso destacado correctamente"
          : "Aviso retirado de destacados",
      );
    } else
      throw new Error(resultado?.error || "No se pudo actualizar el destacado");
  } catch (error) {
    console.error("Error cambiando destacado:", error);
    notificarAdmin("❌ Error: " + error.message);
  }
};

window.eliminarAviso = async function (id) {
  if (window.__elBarrioSubidaEdicionEnCurso) {
    notificarAdmin("Espera a que termine la carga de multimedia antes de eliminar la publicación.", "error");
    return false;
  }
  const usuario = API.getUsuarioActual();
  const aviso = todosLosAvisos.find((a) => String(a.id) === String(id));
  const esAdmin = usuario?.rol === "admin";
  const autor = String(aviso?.created_by || aviso?.user_id || aviso?.usuario_id || "").trim();
  const propietario = !!usuario?.id && autor === String(usuario.id);
  if (!aviso) { notificarAdmin("No se encontró la publicación."); return false; }
  if (!esAdmin && !propietario) { notificarAdmin("Solo el administrador o el propietario pueden eliminar esta publicación."); return false; }
  if (!(await confirmarAdmin("¿Eliminar definitivamente esta publicación? Esta acción no se puede deshacer."))) return false;
  try {
    // Si se cargó un archivo nuevo en el editor pero aún no se guardó,
    // limpiarlo antes de eliminar la publicación.
    const pendientesLimpios = await limpiarMultimediaPendienteEdicion();
    if (!pendientesLimpios) {
      notificarAdmin("No se eliminó la publicación porque no se pudo limpiar la multimedia provisional.", "error");
      return false;
    }
    const apiKey = localStorage.getItem("api_key");
    if (!apiKey) throw new Error("No hay una sesión válida.");
    const resultado = await API.peticion("ELIMINAR", { coleccion: "AVISOS", id: id }, apiKey);
    if (resultado && resultado.success) {
      todosLosAvisos = todosLosAvisos.filter((a) => String(a.id) !== String(id));
      avisosOriginales = avisosOriginales.filter((a) => String(a.id) !== String(id));
      renderizarTablaAvisos();
      const modal = document.getElementById("modal-editar");
      if (modal && String(document.getElementById("edit-id")?.value) === String(id)) modal.style.display = "none";
      if (resultado.mediaEliminada === false) notificarAdmin("Publicación eliminada, pero quedó pendiente borrar su archivo: " + (resultado.advertenciaMedia || "error de Storage"));
      else notificarAdmin("Publicación eliminada y multimedia retirada de Storage.");
      return true;
    }
    throw new Error(resultado?.error || "Error al eliminar");
  } catch (error) {
    console.error("Error al eliminar publicación:", error);
    notificarAdmin("No se pudo eliminar: " + (error?.message || error));
    return false;
  }
};

window.editarAviso = function (id) {
  console.log("✏️ Editando aviso con ID:", id);
  const aviso = todosLosAvisos.find((a) => a.id == id);
  if (!aviso) {
    console.error("Aviso no encontrado:", id);
    notificarAdmin("No se encontró el aviso");
    return;
  }
  console.log("Aviso encontrado:", aviso);
  const campos = {
    "edit-id": aviso.id,
    "edit-titulo": aviso.titulo || "",
    "edit-contenido": aviso.contenido || "",
    "edit-ubicacion": aviso.ubicacion || "",
    "edit-contacto": aviso.contacto || "",
    "edit-fecha_evento": aviso.fecha_evento || "",
    "edit-imagen_url": aviso.imagen_url || "",
    "edit-video_url": aviso.video_url || "",
  };
  for (const [idCampo, valor] of Object.entries(campos)) {
    const elemento = document.getElementById(idCampo);
    if (elemento) {
      elemento.value = valor;
      console.log(`✅ Campo ${idCampo} asignado:`, valor);
    } else console.warn(`⚠️ Campo ${idCampo} no encontrado en el DOM`);
  }

  const chkUrgente = document.getElementById("edit-urgente");
  const chkDestacado = document.getElementById("edit-destacado");
  const usuarioActual = API.getUsuarioActual();
  const puedeCambiarPromocion = usuarioActual?.rol === "admin";
  const btnEliminar = document.getElementById("eliminar-desde-modal");
  if (btnEliminar) {
    const autorAviso = String(aviso.created_by || aviso.user_id || aviso.usuario_id || "").trim();
    const esPropietario = !!usuarioActual?.id && autorAviso === String(usuarioActual.id);
    btnEliminar.hidden = !(puedeCambiarPromocion || esPropietario);
    btnEliminar.onclick = () => window.eliminarAviso(aviso.id);
  }
  if (chkUrgente) {
    chkUrgente.checked = aviso.urgente === true || aviso.urgente === "TRUE" || aviso.urgente === "true" || aviso.urgente === 1 || aviso.urgente === "1";
    chkUrgente.disabled = !puedeCambiarPromocion;
    console.log(`✅ Checkbox urgente: ${chkUrgente.checked}`);
  } else console.warn("⚠️ Campo edit-urgente no encontrado");
  if (chkDestacado) {
    chkDestacado.checked = aviso.destacado === true || aviso.destacado === "TRUE" || aviso.destacado === "true" || aviso.destacado === 1 || aviso.destacado === "1";
    chkDestacado.disabled = !puedeCambiarPromocion;
    console.log(`✅ Checkbox destacado: ${chkDestacado.checked}`);
  } else console.warn("⚠️ Campo edit-destacado no encontrado");

  const vista = document.getElementById("edit-vista-previa");
  if (vista) {
    if (
      aviso.imagen_url &&
      (aviso.imagen_url.startsWith("http://") ||
        aviso.imagen_url.startsWith("https://"))
    )
      vista.innerHTML = `<img src="${aviso.imagen_url}" style="max-width:100%; max-height:180px; border-radius:12px;">`;
    else if (aviso.video_url) {
      let videoEmbed = aviso.video_url;
      if (aviso.video_url.includes("youtube.com/watch?v="))
        videoEmbed = aviso.video_url.replace("watch?v=", "embed/");
      else if (aviso.video_url.includes("youtu.be/")) {
        const videoId = aviso.video_url.split("/").pop();
        videoEmbed = `https://www.youtube.com/embed/${videoId}`;
      } else if (aviso.video_url.includes("cloudinary.com"))
        vista.innerHTML = `<video src="${aviso.video_url}" controls style="max-width:100%; max-height:180px; border-radius:12px;"></video>`;
      else
        vista.innerHTML = `<iframe src="${videoEmbed}" frameborder="0" allowfullscreen style="width:100%; height:180px; border-radius:12px;"></iframe>`;
    } else vista.innerHTML = "";
  } else console.warn("⚠️ edit-vista-previa no encontrado");
  const modal = document.getElementById("modal-editar");
  if (modal) {
    modal.style.display = "flex";
    console.log("✅ Modal abierto");
  } else {
    console.error("❌ Modal no encontrado");
    notificarAdmin("Error: Modal no encontrado");
  }
};

/* aqui va el subir img */
document.addEventListener("DOMContentLoaded", function () {
  setTimeout(cargarAvisosParaAdmin, 500);
  setTimeout(cargarUsuariosAdmin, 500);
  const btnFiltros = document.getElementById("aplicar-filtros"),
    filtroStatus = document.getElementById("filtro-status-admin");
  if (btnFiltros)
    btnFiltros.addEventListener("click", function () {
      filtroStatusActual = filtroStatus?.value || "todos";
      renderizarTablaAvisos();
    });
  if (filtroStatus)
    filtroStatus.addEventListener("change", function () {
      filtroStatusActual = this.value;
      renderizarTablaAvisos();
    });
  document.getElementById("cerrar-modal")?.addEventListener("click", () => {
    document.getElementById("modal-editar").style.display = "none";
  });
  document.getElementById("cancelar-editar")?.addEventListener("click", () => {
    document.getElementById("modal-editar").style.display = "none";
  });
  const tabs = document.querySelectorAll(".filtro");
  tabs.forEach((btn) => {
    btn.addEventListener("click", function () {
      if (this.dataset.tab === "usuarios") cargarUsuariosAdmin();
    });
  });
});

if (typeof UI !== "undefined" && UI.cargarHeader) UI.cargarHeader();
(async function cargarPanelesYFooterAdmin() {
  const panelDesempeno = document.getElementById("tab-desempeno");
  const footerContainer = document.getElementById("footer-container");
  try {
    const [dashboardResponse, footerResponse] = await Promise.all([
      fetch("/common/footer-admin.html?v=20261222-tabs1"),
      fetch("/common/footer-admin-b.html?v=20261222-1")
    ]);
    if (!dashboardResponse.ok || !footerResponse.ok) throw new Error("No se pudieron cargar los componentes administrativos");
    const [dashboardHtml, footerHtml] = await Promise.all([dashboardResponse.text(), footerResponse.text()]);
    if (panelDesempeno) panelDesempeno.innerHTML = dashboardHtml;
    if (footerContainer) {
      footerContainer.innerHTML = footerHtml;
      const yearSpan = footerContainer.querySelector("#admin-footer-year");
      if (yearSpan) yearSpan.textContent = new Date().getFullYear();
      const footer = footerContainer?.querySelector(".footer-admin-b");
      const footerToggle = footerContainer?.querySelector(".footer-admin-compact");
      if (footer && footerToggle && footerToggle.dataset.toggleInit !== "1") {
        footerToggle.dataset.toggleInit = "1";
        footerToggle.addEventListener("click", () => {
          const expanded = !footer.classList.contains("is-expanded");
          footer.classList.toggle("is-expanded", expanded);
          footerToggle.setAttribute("aria-expanded", String(expanded));
          footerToggle.setAttribute("aria-label", expanded ? "Ocultar enlaces e información del sitio" : "Mostrar enlaces e información del sitio");
        });
      }
    }
    window.__ELBARRIO_ADMIN_PANELS_READY__ = true;
    document.dispatchEvent(new CustomEvent("elbarrio:admin-panels-ready"));
  } catch (error) {
    console.error("No se pudieron cargar los paneles del administrador:", error);
    if (panelDesempeno) panelDesempeno.innerHTML = '<div class="admin-panel-loading">No fue posible cargar el desempeño de la plataforma.</div>';
    if (footerContainer) footerContainer.innerHTML = '<footer class="admin-footer-error">El Barrio · Panel administrativo</footer>';
  }
})();
console.log("✅ Script de administración cargado - Conectado a API real");


// Ficha modal de usuario y estadísticas de sus publicaciones.
(function instalarFichaUsuarioAdmin() {
  if (window.__elBarrioFichaUsuarioInstalada) return;
  window.__elBarrioFichaUsuarioInstalada = true;
  const esc = function(v) { const n=document.createElement("span"); n.textContent=v==null?"":String(v); return n.innerHTML; };
  const num = function(v) { const n=Number(v); return Number.isFinite(n)?n:0; };
  const fmt = function(v) { return num(v).toLocaleString("es-MX"); };
  const fecha = function(v) {
    if (!v) return "No disponible";
    const d=new Date(v);
    return Number.isNaN(d.getTime())?esc(v):d.toLocaleString("es-MX",{timeZone:"America/Bahia_Banderas",dateStyle:"medium",timeStyle:"short"});
  };
  function actualizarCieloModalesAdmin() {
    const partes=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Bahia_Banderas",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
    const valores=Object.fromEntries(partes.map(p=>[p.type,p.value]));
    const hora=Number(valores.hour)+Number(valores.minute)/60;
    const cielo=hora>=6&&hora<9?"amanecer":hora>=9&&hora<17?"dia":hora>=17&&hora<20?"atardecer":"noche";
    document.querySelectorAll("#modal-editar > .eb-admin-modal-panel,#modal-ficha-usuario .fu-panel").forEach(panel=>{panel.dataset.cielo=cielo;});
  }
  actualizarCieloModalesAdmin();
  window.setInterval(actualizarCieloModalesAdmin,60000);

  function asegurarModal() {
    if (document.getElementById("modal-ficha-usuario")) return;
    const st=document.createElement("style");
    st.id="estilos-modal-ficha-usuario";
    st.textContent = '.fila-usuario-detalle{cursor:pointer}.fila-usuario-detalle:focus-visible{outline:2px solid #4a90a4;outline-offset:2px}'+
      '#modal-ficha-usuario{position:fixed;inset:0;z-index:12000;display:none;align-items:center;justify-content:center;padding:clamp(8px,2vh,22px);box-sizing:border-box;background:rgba(12,24,38,.72);backdrop-filter:blur(10px)}'+
      '#modal-ficha-usuario .fu-panel{width:min(100%,760px);max-width:760px;max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;background:linear-gradient(145deg,#fff,#f4f7fb);color:#263849;border:1px solid #fff;border-radius:17px;box-shadow:0 18px 55px rgba(8,20,35,.28);padding:18px 20px;scrollbar-width:none;-ms-overflow-style:none}'+
      '#modal-ficha-usuario .fu-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-bottom:0;border:0}'+
      '#modal-ficha-usuario .fu-head h2{margin:0;font-size:15px;color:inherit}#modal-ficha-usuario .fu-sub{margin:4px 0 0;color:inherit;opacity:.84;font-size:11px;letter-spacing:.2px;overflow-wrap:anywhere}'+
      '#modal-ficha-usuario .fu-close{width:35px;height:35px;flex:0 0 35px;cursor:pointer;font-size:20px;line-height:1}'+
      '#modal-ficha-usuario .fu-section{margin-top:13px}#modal-ficha-usuario .fu-section h3{margin:0 0 8px;font-size:.88rem;color:#2c465c}'+
      '#modal-ficha-usuario .fu-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}#modal-ficha-usuario .fu-field{min-width:0;padding:8px 10px;border:1px solid #e3eaf1;border-radius:9px;background:#fff}'+
      '#modal-ficha-usuario .fu-label{display:block;color:#7b8b9a;font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}#modal-ficha-usuario .fu-value{display:block;font-size:.88rem;font-weight:600;overflow-wrap:anywhere}'+
      '#modal-ficha-usuario .fu-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}#modal-ficha-usuario .fu-stat{padding:10px;border-radius:10px;background:#fff;border:1px solid #e2eaf1}'+
      '#modal-ficha-usuario .fu-stat span{display:block;font-size:.66rem;color:#728394;text-transform:uppercase}#modal-ficha-usuario .fu-stat strong{display:block;margin-top:4px;font-size:1.18rem;color:#29465d}'+
      '#modal-ficha-usuario .fu-box{margin-top:12px;padding:14px;border:1px solid #e2eaf1;border-radius:14px;background:#fff}#modal-ficha-usuario .fu-box h4{margin:0 0 10px;font-size:.9rem;color:#344f65}'+
      '#modal-ficha-usuario .fu-chart{display:block;width:100%;height:170px}#modal-ficha-usuario .fu-table-wrap{overflow-x:auto}#modal-ficha-usuario .fu-table{width:100%;border-collapse:collapse;font-size:.78rem}'+
      '#modal-ficha-usuario .fu-table th{text-align:left;white-space:nowrap;background:#edf2f6;padding:9px}#modal-ficha-usuario .fu-table td{padding:9px;border-top:1px solid #e8edf2}#modal-ficha-usuario .fu-aviso-cell{display:flex;align-items:center;gap:10px;min-width:190px}#modal-ficha-usuario .fu-aviso-thumb{display:block;width:48px;height:48px;flex:0 0 48px;object-fit:cover;border-radius:9px;background:#edf2f6;border:1px solid #e2eaf1}#modal-ficha-usuario .fu-aviso-placeholder{display:grid;place-items:center;width:48px;height:48px;flex:0 0 48px;border-radius:9px;background:#edf2f6;color:#8293a2;font-size:18px}#modal-ficha-usuario .fu-num{text-align:right;white-space:nowrap}#modal-ficha-usuario .fu-muted{color:#728394;padding:16px 4px}'+
      '#modal-ficha-usuario .fu-admin-form{padding:10px;border:1px solid #dfe7ee;border-radius:13px;background:#fff;font-size:.82rem}#modal-ficha-usuario .fu-admin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#modal-ficha-usuario .fu-admin-grid label{display:grid;gap:5px;font-weight:600;color:#536779}#modal-ficha-usuario .fu-admin-form select{width:100%;padding:8px;border:1px solid #d6e0e8;border-radius:8px;background:#fff;font:inherit}#modal-ficha-usuario .fu-admin-form fieldset{margin:12px 0 0;padding:10px;border:1px solid #e1e8ef;border-radius:9px}#modal-ficha-usuario .fu-admin-form legend{padding:0 5px;font-weight:600}#modal-ficha-usuario .fu-categorias{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}#modal-ficha-usuario .fu-categorias label{display:flex;align-items:center;gap:6px}#modal-ficha-usuario .fu-admin-actions{display:flex;align-items:center;gap:12px;margin-top:12px;flex-wrap:wrap}#modal-ficha-usuario .fu-admin-actions button,#modal-ficha-usuario .fu-close{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:44px;padding:.75rem 1.15rem;border:1px solid #d2e0e5;border-radius:999px;background:#fff;color:#2c3e50;font:750 .88rem system-ui;line-height:1.2;cursor:pointer;text-decoration:none;box-shadow:none;transition:transform .2s,box-shadow .2s,background-color .2s,border-color .2s,color .2s}'+
      '#modal-ficha-usuario .fu-admin-actions button{background:#f5b042;border-color:#f5b042;color:#243746;box-shadow:0 8px 22px rgba(0,0,0,.14)}'+
      '#modal-ficha-usuario .fu-admin-actions button:hover{background:#e9a12e;border-color:#e9a12e;box-shadow:0 10px 25px rgba(0,0,0,.17);transform:translateY(-2px)}'+
      '#modal-ficha-usuario .fu-close{min-width:44px;padding:.5rem 1rem;font-size:20px}#modal-ficha-usuario .fu-close:hover{background:#f4f8fa;border-color:#bdcfd9;color:#243746;transform:translateY(-1px)}'+
      '#modal-ficha-usuario .fu-admin-actions button:focus-visible,#modal-ficha-usuario .fu-close:focus-visible{outline:3px solid rgba(52,152,219,.32);outline-offset:2px}'+
      '#modal-ficha-usuario .fu-admin-actions button:disabled{opacity:.56;cursor:not-allowed;transform:none;box-shadow:none}'+
      '@media(max-width:620px){#modal-ficha-usuario{padding:8px}#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#modal-ficha-usuario .fu-panel{width:100%;max-width:100%;max-height:calc(100dvh - 16px);border-radius:14px;padding:14px}}@media(max-width:380px){#modal-ficha-usuario .fu-fields{grid-template-columns:1fr}#modal-ficha-usuario .fu-admin-grid{grid-template-columns:1fr}}';
    st.textContent += '@media(max-width:620px){#modal-ficha-usuario{padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);align-items:stretch}#modal-ficha-usuario .fu-panel{display:block;width:100%;max-width:none;max-height:100dvh;height:100%;overflow-y:auto;overscroll-behavior:contain;border-radius:0;padding:10px 12px calc(12px + env(safe-area-inset-bottom));box-sizing:border-box}#modal-ficha-usuario .fu-panel>.fu-head{position:sticky;top:-10px;z-index:5;min-height:58px;align-items:center;gap:10px;margin:0 -1px 10px;padding:10px 2px 12px;background:linear-gradient(180deg,#f7f9fc 85%,rgba(247,249,252,.94));}#modal-ficha-usuario .fu-head h2{font-size:1rem!important;overflow-wrap:anywhere}#modal-ficha-usuario .fu-sub{font-size:.72rem;overflow-wrap:anywhere}#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#modal-ficha-usuario .fu-field,#modal-ficha-usuario .fu-stat{min-width:0;padding:8px}#modal-ficha-usuario .fu-value{font-size:.8rem;overflow-wrap:anywhere;word-break:break-word}#modal-ficha-usuario .fu-box{padding:10px;margin-top:9px}#modal-ficha-usuario .fu-admin-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#modal-ficha-usuario .fu-admin-form select{min-width:0;width:100%;font-size:16px}#modal-ficha-usuario .fu-admin-actions{align-items:stretch;flex-direction:column;gap:8px}#modal-ficha-usuario .fu-admin-actions button{width:100%;min-height:46px}#modal-ficha-usuario .fu-table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}}@media(max-width:380px){#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-admin-grid{grid-template-columns:minmax(0,1fr)}#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#modal-ficha-usuario .fu-box{padding:8px}}@media(max-height:520px) and (max-width:900px){#modal-ficha-usuario .fu-panel{padding-top:6px}#modal-ficha-usuario .fu-panel>.fu-head{min-height:48px;padding-top:6px;padding-bottom:8px}}';
    st.textContent +=
      '#modal-ficha-usuario{overscroll-behavior:contain}'+
      '#modal-ficha-usuario .fu-panel{display:flex;flex-direction:column;min-width:0;box-sizing:border-box}'+
      '#modal-ficha-usuario .fu-panel>.fu-head{flex:0 0 auto}'+
      '#modal-ficha-usuario .fu-section{min-width:0}'+
      '#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}'+
      '#modal-ficha-usuario .fu-field,#modal-ficha-usuario .fu-stat{min-width:0;overflow-wrap:anywhere}'+
      '#modal-ficha-usuario .fu-value{overflow-wrap:anywhere;word-break:break-word}'+
      '#modal-ficha-usuario .fu-box{min-width:0;max-width:100%;overflow:hidden}'+
      '#modal-ficha-usuario .fu-table-wrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}'+
      '#modal-ficha-usuario .fu-table{min-width:560px}'+
      '#modal-ficha-usuario .fu-admin-grid{grid-template-columns:repeat(2,minmax(0,1fr))}'+
      '@media(max-width:700px){#modal-ficha-usuario{align-items:stretch;justify-content:stretch;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}#modal-ficha-usuario .fu-panel{width:100%;max-width:none;height:100%;max-height:100%;border:0;border-radius:0;padding:10px 14px calc(12px + env(safe-area-inset-bottom));overflow-y:auto;overscroll-behavior:contain}#modal-ficha-usuario .fu-panel>.fu-head{position:sticky;top:-10px;z-index:5;min-height:58px;gap:10px;margin:0 0 12px;padding:10px 12px}#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))}#modal-ficha-usuario .fu-admin-actions{align-items:stretch;flex-direction:column}#modal-ficha-usuario .fu-admin-actions button{width:100%}}'+
      '@media(max-width:390px){#modal-ficha-usuario .fu-fields{grid-template-columns:1fr}#modal-ficha-usuario .fu-admin-grid,#modal-ficha-usuario .fu-categorias{grid-template-columns:1fr}}'+
      '@media(max-height:560px) and (max-width:900px){#modal-ficha-usuario .fu-panel{padding-top:7px}#modal-ficha-usuario .fu-panel>.fu-head{min-height:48px;padding-top:7px;padding-bottom:7px}}';

    st.textContent +=
      '#modal-ficha-usuario{z-index:30000!important;isolation:isolate;overscroll-behavior:contain}'+
      '#modal-ficha-usuario .fu-panel{position:relative;isolation:isolate;width:min(100%,760px);max-width:760px;max-height:calc(100dvh - 32px);padding:18px 20px;gap:0;scrollbar-width:none;-ms-overflow-style:none}'+
      '#modal-ficha-usuario .fu-panel::-webkit-scrollbar{display:none;width:0;height:0}'+
      '#modal-ficha-usuario .fu-head{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;justify-content:space-between;flex:0 0 auto;min-height:64px;margin:0 0 14px!important;padding:13px 16px!important;border:0!important;border-radius:15px!important;background:linear-gradient(180deg,#101b33 0%,#1d3152 62%,#405a78 100%);color:#fff;box-sizing:border-box;transition:background 1.4s ease}'+
      '#modal-ficha-usuario .fu-head:before,#modal-ficha-usuario .fu-head:after{content:"";position:absolute;inset:0;z-index:0;pointer-events:none}'+
      '#modal-ficha-usuario .fu-head:before{opacity:.9;background-image:radial-gradient(circle at 8% 24%,#fff 0 1px,transparent 1.7px),radial-gradient(circle at 29% 31%,#fff 0 1px,transparent 2px),radial-gradient(circle at 68% 52%,#fff 0 1px,transparent 2px),radial-gradient(circle at 91% 65%,#dceaff 0 1px,transparent 1.8px)}'+
      '#modal-ficha-usuario .fu-head:after{inset:auto -8% -28px -8%;height:65px;opacity:.25;background:radial-gradient(ellipse at 16% 65%,#d9e4ef 0 13%,transparent 14%),radial-gradient(ellipse at 71% 62%,#d9e4ef 0 16%,transparent 17%);filter:blur(2px)}'+
      '#modal-ficha-usuario .fu-head>*{position:relative;z-index:1}'+
      '#modal-ficha-usuario .fu-head h2{margin:0!important;color:#fff!important;font-size:1.08rem!important;font-weight:750;line-height:1.25;letter-spacing:-.02em;overflow-wrap:anywhere}'+
      '#modal-ficha-usuario .fu-sub{display:block;margin:4px 0 0!important;color:rgba(239,245,249,.84)!important;font-size:.76rem!important;line-height:1.35;overflow-wrap:anywhere}'+
      '#modal-ficha-usuario .fu-close{display:grid!important;place-items:center;flex:0 0 42px;width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;padding:0!important;border:1px solid rgba(255,255,255,.28)!important;border-radius:50%!important;background:rgba(255,255,255,.09)!important;color:#fff!important;font-size:20px!important;line-height:1;box-shadow:none!important}'+
      '#modal-ficha-usuario .fu-close:hover{background:rgba(255,255,255,.18)!important;border-color:rgba(255,255,255,.5)!important;transform:rotate(90deg)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-head{background:linear-gradient(180deg,#9fc8e2 0%,#d4e6ed 72%,#edf1ef 100%)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-head:before{opacity:.12}#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-head:after{opacity:.3}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-head h2{color:#173247!important;text-shadow:0 1px 0 rgba(255,255,255,.45)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-sub{color:#29485d!important;text-shadow:0 1px 0 rgba(255,255,255,.55)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="dia"] .fu-close{border-color:rgba(23,50,71,.35)!important;background:rgba(255,255,255,.48)!important;color:#173247!important}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="amanecer"] .fu-head{background:linear-gradient(180deg,#586d91 0%,#d59b9a 58%,#f4d2ad 100%)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="atardecer"] .fu-head{background:linear-gradient(180deg,#354567 0%,#a86d83 57%,#f0b98d 100%)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="amanecer"] .fu-sub,#modal-ficha-usuario .fu-panel[data-cielo="atardecer"] .fu-sub{color:#fff!important;text-shadow:0 1px 2px rgba(12,25,43,.9)}'+
      '#modal-ficha-usuario .fu-panel[data-cielo="noche"] .fu-head{background:linear-gradient(180deg,#101b33 0%,#1d3152 62%,#405a78 100%)}'+
      '#modal-ficha-usuario .fu-admin-form{padding:14px;border:1px solid #dfe7ee;border-radius:15px;background:linear-gradient(145deg,#fff,#f8fafc)}'+
      '#modal-ficha-usuario .fu-admin-grid{gap:10px}#modal-ficha-usuario .fu-admin-form label{min-width:0;color:#40576b;font-size:.84rem}'+
      '#modal-ficha-usuario .fu-admin-form select{min-height:44px;padding:10px 12px;border:1px solid #d6e2eb;border-radius:12px;background:#fff;color:#243746;font:500 16px system-ui;box-sizing:border-box}'+
      '#modal-ficha-usuario .fu-admin-form fieldset{margin-top:14px;padding:12px;border:1px solid #e0e8ef;border-radius:13px}'+
      '#modal-ficha-usuario .fu-categorias{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}#modal-ficha-usuario .fu-categorias label{min-width:0;min-height:38px;padding:7px 9px;border:1px solid #e7edf2;border-radius:10px;background:#fff;font-weight:550}'+
      '#modal-ficha-usuario .fu-categorias input{width:18px;height:18px;flex:0 0 18px;accent-color:#e9a12e}'+
      '#modal-ficha-usuario .fu-admin-actions{gap:10px}#modal-ficha-usuario .fu-admin-actions button{min-height:46px;padding:11px 20px;border-radius:999px}'+
      '#modal-ficha-usuario .fu-section h3{font-size:.9rem;letter-spacing:-.01em}'+
      '@media(max-width:700px){#modal-ficha-usuario{align-items:stretch!important;justify-content:stretch!important;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)!important}#modal-ficha-usuario .fu-panel{display:flex!important;flex-direction:column!important;width:100%!important;max-width:none!important;height:100%!important;max-height:100%!important;min-height:0!important;overflow-y:auto!important;overscroll-behavior:contain!important;border:0!important;border-radius:0!important;padding:10px 14px calc(12px + env(safe-area-inset-bottom))!important;gap:0!important}#modal-ficha-usuario .fu-panel>.fu-head{position:sticky!important;top:-10px!important;z-index:10!important;min-height:58px!important;margin:0 0 12px!important;padding:10px 12px!important;border-radius:13px!important}#modal-ficha-usuario .fu-head h2{font-size:1rem!important}#modal-ficha-usuario .fu-sub{font-size:.72rem!important}#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}#modal-ficha-usuario .fu-admin-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}#modal-ficha-usuario .fu-admin-actions{align-items:stretch!important;flex-direction:column!important}#modal-ficha-usuario .fu-admin-actions button{width:100%!important}#modal-ficha-usuario .fu-box{padding:10px!important;margin-top:9px!important}#modal-ficha-usuario .fu-chart{max-width:100%}#modal-ficha-usuario .fu-table-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}}'+
      '@media(max-width:390px){#modal-ficha-usuario .fu-fields,#modal-ficha-usuario .fu-admin-grid,#modal-ficha-usuario .fu-categorias{grid-template-columns:minmax(0,1fr)!important}#modal-ficha-usuario .fu-stats{grid-template-columns:repeat(2,minmax(0,1fr))!important}#modal-ficha-usuario .fu-admin-form{padding:10px!important}#modal-ficha-usuario .fu-admin-form fieldset{padding:9px!important}}'+
      '@media(max-height:560px) and (max-width:900px){#modal-ficha-usuario .fu-panel{padding-top:7px!important}#modal-ficha-usuario .fu-panel>.fu-head{min-height:48px!important;padding:7px 10px!important;margin-bottom:8px!important}}'+
      '@media(prefers-reduced-motion:reduce){#modal-ficha-usuario .fu-head,#modal-ficha-usuario .fu-head:before,#modal-ficha-usuario .fu-head:after,#modal-ficha-usuario .fu-close{transition:none!important;animation:none!important}}'+
      '#modal-ficha-usuario .fu-panel{display:flex!important;flex-direction:column!important;max-height:calc(100dvh - 40px)!important;min-height:0!important;padding:0!important;overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior:contain!important;-webkit-overflow-scrolling:touch!important;touch-action:pan-y!important;scrollbar-width:thin!important}'+
      '#modal-ficha-usuario .fu-panel>.fu-head{width:100%!important;min-height:76px!important;margin:0!important;padding:17px 20px!important;border:0!important;border-radius:0!important;box-sizing:border-box!important}'+
      '#modal-ficha-usuario .fu-panel>.fu-section{margin:13px 20px 0!important}'+
      '#modal-ficha-usuario .fu-panel>.fu-section:last-child{margin-bottom:20px!important}'+
      '@media(max-width:560px){#modal-ficha-usuario .fu-panel{padding:0!important}#modal-ficha-usuario .fu-panel>.fu-head{padding:15px 16px!important;border-radius:0!important}#modal-ficha-usuario .fu-panel>.fu-section{margin-left:15px!important;margin-right:15px!important}}';

    document.head.appendChild(st);
    const modal=document.createElement("div"); modal.id="modal-ficha-usuario";
    modal.innerHTML='<section class="fu-panel eb-admin-modal-panel" role="dialog" aria-modal="true" aria-labelledby="fu-titulo">'+
      '<header class="fu-head eb-admin-modal-head"><div class="eb-admin-modal-head-copy"><h2 id="fu-titulo">Ficha del usuario</h2><p id="fu-subtitulo" class="fu-sub eb-admin-modal-subtitle"></p></div><button type="button" class="fu-close eb-admin-modal-close" id="fu-cerrar" aria-label="Cerrar ficha">×</button></header>'+
      '<section class="fu-section"><h3>Datos del usuario</h3><div id="fu-datos" class="fu-fields"><div class="fu-muted">Cargando datos…</div></div></section>'+
      '<section class="fu-section" id="fu-admin-edit" hidden><h3>Administración del perfil</h3><form id="fu-admin-form" class="fu-admin-form">'+
      '<div class="fu-admin-grid"><label>Rol<select name="rol"><option value="usuario">Usuario</option><option value="admin">Administrador</option></select></label>'+
      '<label>Estado<select name="activo"><option value="true">Activo</option><option value="false">Inactivo</option></select></label></div>'+
      '<fieldset><legend>Categorías permitidas</legend><div class="fu-categorias">'+
      '<label><input type="checkbox" name="categorias" value="urgente"> Urgente</label><label><input type="checkbox" name="categorias" value="escuelas"> Escuelas</label>'+
      '<label><input type="checkbox" name="categorias" value="servicios"> Servicios</label><label><input type="checkbox" name="categorias" value="comercios"> Comercios</label>'+
      '<label><input type="checkbox" name="categorias" value="eventos"> Eventos</label><label><input type="checkbox" name="categorias" value="gobierno"> Gobierno</label>'+
      '<label><input type="checkbox" name="categorias" value="varios"> Varios</label></div></fieldset>'+
      '<div class="fu-admin-actions"><button type="submit">Guardar perfil</button><span id="fu-admin-status" role="status" aria-live="polite"></span></div></form></section>'+
      '<section class="fu-section"><h3>Estadísticas de sus publicaciones</h3><div class="fu-stats">'+
      '<div class="fu-stat"><span>Publicaciones</span><strong id="fu-total">…</strong></div><div class="fu-stat"><span>Avisos activos</span><strong id="fu-activos">…</strong></div><div class="fu-stat"><span>Vistas totales</span><strong id="fu-vistas">…</strong></div>'+
      '<div class="fu-stat"><span>Votos positivos</span><strong id="fu-positivos">…</strong></div><div class="fu-stat"><span>Votos negativos</span><strong id="fu-negativos">…</strong></div><div class="fu-stat"><span>Comentarios</span><strong id="fu-comentarios">…</strong></div><div class="fu-stat"><span>Interacciones</span><strong id="fu-interacciones">…</strong></div></div>'+
      '<div class="fu-box"><h4>Publicaciones de los últimos 30 días</h4><canvas id="fu-chart" class="fu-chart"></canvas></div>'+
      '<div class="fu-box"><h4>Rendimiento por aviso</h4><div class="fu-table-wrap"><table class="fu-table"><thead><tr><th scope="col" title="Aviso" aria-label="Aviso">📣</th><th scope="col" title="Estado" aria-label="Estado">🚦</th><th scope="col" class="fu-num" title="Efectividad" aria-label="Efectividad">🎯</th><th scope="col" class="fu-num" title="Vistas" aria-label="Vistas">👁️</th><th scope="col" class="fu-num" title="Votos positivos" aria-label="Votos positivos">👍</th><th scope="col" class="fu-num" title="Votos negativos" aria-label="Votos negativos">👎</th><th scope="col" class="fu-num" title="Interacciones" aria-label="Interacciones">⚡</th></tr></thead><tbody id="fu-avisos"><tr><td colspan="7" class="fu-muted">Cargando estadísticas…</td></tr></tbody></table></div></div></section></section>';
    document.body.appendChild(modal);
    const cerrar=function(){modal.style.display="none";document.body.style.overflow="";};
    modal.querySelector("#fu-cerrar").addEventListener("click",cerrar);
    modal.addEventListener("click",function(e){if(e.target===modal)cerrar();});
    modal.addEventListener("submit", async function(e) {
      if (e.target.id !== "fu-admin-form") return;
      e.preventDefault();
      const form=e.target, status=document.getElementById("fu-admin-status"), boton=form.querySelector('button[type="submit"]');
      const objetivo=form.dataset.userId;
      if (!objetivo) return;
      const categorias=Array.from(form.querySelectorAll('input[name="categorias"]:checked')).map(x=>x.value);
      const rolNuevo=form.elements.rol.value;
      const payload={rol:rolNuevo,activo:form.elements.activo.value==="true",categorias:rolNuevo==="admin"?"todas":categorias.join(",")};
      if (!categorias.length) { status.textContent="Selecciona al menos una categoría."; return; }
      boton.disabled=true; status.textContent="Guardando…";
      try {
        const client=typeof window.getSupabaseClient==="function"?await window.getSupabaseClient():await window.obtenerSupabaseClient();
        const {data,error}=await client.from("usuarios").update(payload).eq("id",objetivo).select("id,rol,categorias,activo").single();
        if(error) throw error;
        const item=(window.__elBarrioUsuariosAdmin||[]).find(u=>String(u.id)===String(objetivo));
        if(item) Object.assign(item,data);
        status.textContent="Perfil actualizado.";
        await cargarUsuariosAdmin();
        const actual=(window.__elBarrioUsuariosAdmin||[]).find(u=>String(u.id)===String(objetivo));
        if(actual) { form.elements.rol.value=actual.rol||"usuario"; form.elements.activo.value=actual.activo===false?"false":"true"; }
      } catch(error) {
        console.error("Error actualizando perfil de usuario:",error);
        status.textContent=error.message||"No se pudo actualizar el perfil.";
      } finally { boton.disabled=false; }
    });
    document.addEventListener("keydown",function(e){if(e.key==="Escape"&&modal.style.display==="flex")cerrar();});
  }
  function dibujarGrafica(avisos) {
    const canvas=document.getElementById("fu-chart"); if(!canvas)return;
    const ratio=window.devicePixelRatio||1, ancho=Math.max(280,Math.floor(canvas.parentElement.clientWidth-28)), alto=170;
    canvas.width=ancho*ratio;canvas.height=alto*ratio;canvas.style.width="100%";canvas.style.height=alto+"px";
    const ctx=canvas.getContext("2d");ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,ancho,alto);
    const hoyTxt=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bahia_Banderas",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const p=hoyTxt.split("-").map(Number),hoy=new Date(Date.UTC(p[0],p[1]-1,p[2])),dias=[];
    for(let i=29;i>=0;i--){const d=new Date(hoy);d.setUTCDate(hoy.getUTCDate()-i);dias.push(d);}
    const clave=function(v){const d=new Date(v);if(Number.isNaN(d.getTime()))return "";return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bahia_Banderas",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);};
    const conteo=new Map();avisos.forEach(function(a){const k=clave(a.created_at);if(k)conteo.set(k,(conteo.get(k)||0)+1);});
    const vals=dias.map(function(d){return conteo.get(clave(d))||0;}),max=Math.max(1,...vals),pad={l:32,r:8,t:10,b:28},cw=ancho-pad.l-pad.r,ch=alto-pad.t-pad.b;
    ctx.font="10px system-ui";ctx.textAlign="right";ctx.textBaseline="middle";
    for(let i=0;i<=4;i++){const y=pad.t+ch-ch*i/4;ctx.strokeStyle="#e7edf2";ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(ancho-pad.r,y);ctx.stroke();ctx.fillStyle="#728394";ctx.fillText(String(Math.round(max*i/4)),pad.l-5,y);}
    ctx.strokeStyle="#e5a33b";ctx.lineWidth=2.5;ctx.beginPath();vals.forEach(function(v,i){const x=pad.l+cw*i/(vals.length-1),y=pad.t+ch-(v/max)*ch;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();
    ctx.fillStyle="#e5a33b";vals.forEach(function(v,i){const x=pad.l+cw*i/(vals.length-1),y=pad.t+ch-(v/max)*ch;ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill();});
    ctx.fillStyle="#728394";ctx.textAlign="center";ctx.textBaseline="top";dias.forEach(function(d,i){if(i%5===0||i===dias.length-1)ctx.fillText(d.toLocaleDateString("es-MX",{day:"2-digit",month:"2-digit",timeZone:"UTC"}),pad.l+cw*i/(dias.length-1),alto-pad.b+7);});
  }
  async function abrirFicha(id) {
    asegurarModal();
    const modal=document.getElementById("modal-ficha-usuario");
    const usuario=(window.__elBarrioUsuariosAdmin||[]).find(function(u){return String(u.id)===String(id);})||{};
    document.getElementById("fu-titulo").textContent=usuario.nombre||usuario.email||"Ficha del usuario";
    document.getElementById("fu-subtitulo").textContent=[usuario.email,usuario.rol==="admin"?"Administrador":"Usuario",usuario.activo===true||String(usuario.activo).toUpperCase()==="TRUE"?"Activo":"Inactivo"].filter(Boolean).join(" · ")||"Detalle del usuario";
    const campos=[["Nombre",usuario.nombre],["Correo electrónico",usuario.email],["Teléfono",usuario.telefono],["Dirección",usuario.direccion],["Rol",usuario.rol||"usuario"],
      ["Estado",usuario.activo===true||String(usuario.activo).toUpperCase()==="TRUE"?"Activo":"Inactivo"],["Categorías",usuario.categorias],
      ["Registro",fecha(usuario.fecha_registro||usuario.created_at)],["Último acceso",fecha(usuario.ultimo_acceso)],["ID",usuario.id]].filter(function(c){return c[1]!==undefined&&c[1]!==null&&String(c[1]).trim()!=="";});
    document.getElementById("fu-datos").innerHTML=campos.map(function(c){return '<div class="fu-field"><span class="fu-label">'+esc(c[0])+'</span><span class="fu-value">'+esc(c[1])+'</span></div>';}).join("")||'<div class="fu-muted">No hay datos adicionales disponibles.</div>';
    const esAdmin=API.getUsuarioActual()?.rol==="admin";
    const edit=document.getElementById("fu-admin-edit"), formAdmin=document.getElementById("fu-admin-form");
    if(edit&&formAdmin){
      edit.hidden=!esAdmin;
      if(esAdmin){
        formAdmin.dataset.userId=String(id);
        formAdmin.elements.rol.value=usuario.rol||"usuario";
        formAdmin.elements.activo.value=usuario.activo===false||String(usuario.activo).toUpperCase()==="FALSE"?"false":"true";
        const raw=Array.isArray(usuario.categorias)?usuario.categorias:(String(usuario.categorias||"todas").toLowerCase()==="todas"?["urgente","escuelas","servicios","comercios","eventos","gobierno","varios"]:String(usuario.categorias).split(",").map(x=>x.trim().toLowerCase()));
        formAdmin.querySelectorAll('input[name="categorias"]').forEach(x=>{x.checked=raw.includes(x.value);});
        const rolSelect=formAdmin.elements.rol;
        if(String(id)===String(API.getUsuarioActual()?.id)){rolSelect.disabled=true;rolSelect.title="No puedes cambiar tu propio rol desde esta ficha.";}
        else {rolSelect.disabled=false;rolSelect.title="";}
        if(!formAdmin.dataset.roleChangeInit){
          formAdmin.dataset.roleChangeInit="1";
          rolSelect.addEventListener("change",()=>{
            if(rolSelect.value==="usuario"){
              const checks=Array.from(formAdmin.querySelectorAll('input[name="categorias"]'));
              checks.forEach(x=>{x.checked=x.value==="varios";});
            }
          });
        }
        document.getElementById("fu-admin-status").textContent="";
      }
    }
    ["fu-total","fu-activos","fu-vistas","fu-positivos","fu-negativos","fu-comentarios","fu-interacciones"].forEach(function(k){document.getElementById(k).textContent="…";});
    document.getElementById("fu-avisos").innerHTML='<tr><td colspan="6" class="fu-muted">Cargando estadísticas…</td></tr>';
    modal.style.display="flex";actualizarCieloModalesAdmin();document.body.style.overflow="hidden";
    try {
      const client=typeof window.getSupabaseClient==="function"?await window.getSupabaseClient():null;
      if(!client)throw new Error("No está disponible la conexión con Supabase.");
      const metricas = await obtenerMetricasPublicacionesUsuario(client, id);
      const lista = metricas.lista;
      [["fu-total",metricas.avisos],["fu-activos",metricas.activos],["fu-vistas",metricas.vistas],["fu-positivos",metricas.positivos],["fu-negativos",metricas.negativos],["fu-comentarios",metricas.comentarios],["fu-interacciones",metricas.interacciones]].forEach(function(p){document.getElementById(p[0]).textContent=fmt(p[1]);});
      dibujarGrafica(lista);
      const tbody=document.getElementById("fu-avisos");
      if(!lista.length) tbody.innerHTML='<tr><td colspan="7" class="fu-muted">Este usuario todavía no tiene publicaciones.</td></tr>';
      else {
        const ordenados=lista.map(function(a){
          const v=metricas.porAviso.get(String(a.id))||{positivos:0,negativos:0,comentarios:0};
          const vistas=Math.max(0,Number(a.vistas)||0);
          const interacciones=v.positivos+v.negativos+v.comentarios;
          const efectividad=vistas>0?((v.positivos+v.comentarios)/vistas)*100:0;
          return {aviso:a,datos:v,vistas:vistas,interacciones:interacciones,efectividad:efectividad};
        }).sort(function(a,b){return b.efectividad-a.efectividad || b.interacciones-a.interacciones || b.vistas-a.vistas;});
        tbody.innerHTML=ordenados.map(function(item){
          const a=item.aviso,v=item.datos;
          const estado=a.status||"pendiente", label=estado==="activo"?"Activo":estado==="rechazado"?"Rechazado":estado==="pendiente"?"Pendiente":estado;
          const imagen=typeof a.imagen_url==="string"?a.imagen_url.trim():"";
          const miniatura=imagen&&(imagen.startsWith("https://")||imagen.startsWith("http://"))?'<img class="fu-aviso-thumb" src="'+esc(imagen)+'" alt="Imagen de '+esc(a.titulo||"aviso")+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">':'<span class="fu-aviso-placeholder" aria-hidden="true">▧</span>';
          return '<tr><td><div class="fu-aviso-cell">'+miniatura+'<div><strong>'+esc(a.titulo||"Sin título")+'</strong><br><small>'+fmt(v.comentarios)+' comentarios</small></div></div></td><td>'+esc(label)+'</td><td class="fu-num"><strong>'+item.efectividad.toFixed(1)+'%</strong></td><td class="fu-num">'+fmt(item.vistas)+'</td><td class="fu-num">'+fmt(v.positivos)+'</td><td class="fu-num">'+fmt(v.negativos)+'</td><td class="fu-num">'+fmt(item.interacciones)+'</td></tr>';
        }).join("");
      }
    } catch(error) {
      console.error("No se pudo cargar la ficha estadística del usuario:",error);
      document.getElementById("fu-avisos").innerHTML='<tr><td colspan="7" class="fu-muted">No se pudieron cargar las estadísticas: '+esc(error.message||error)+'</td></tr>';
      ["fu-total","fu-activos","fu-vistas","fu-positivos","fu-negativos","fu-comentarios","fu-interacciones"].forEach(function(k){document.getElementById(k).textContent="—";});
    }
  }
  window.verFichaUsuarioAdmin=abrirFicha;
  function conectarFilas(){
    const tabla=document.getElementById("tabla-usuarios-cuerpo");if(!tabla||tabla.dataset.fichaUsuarioInit==="1")return;tabla.dataset.fichaUsuarioInit="1";
    const activar=function(fila){if(fila&&fila.dataset.userId)abrirFicha(fila.dataset.userId);};
    tabla.addEventListener("click",function(e){if(e.target.closest("button,a,input,select,textarea"))return;activar(e.target.closest("tr.fila-usuario-detalle"));});
    tabla.addEventListener("keydown",function(e){if(e.key!=="Enter"&&e.key!==" ")return;const fila=e.target.closest("tr.fila-usuario-detalle");if(!fila)return;e.preventDefault();activar(fila);});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",conectarFilas,{once:true});else conectarFilas();
  new MutationObserver(conectarFilas).observe(document.documentElement,{childList:true,subtree:true});
})();

async function cargarUsuariosAdmin() {
  const tablaUsuarios = document.getElementById("tabla-usuarios-cuerpo");
  if (!tablaUsuarios) return;
  try {
    const apiKey = localStorage.getItem("api_key"),
      usuario = API.getUsuarioActual();
    if (!apiKey || String(usuario?.rol || "").trim().toLowerCase() !== "admin" || usuario?.activo === false) {
      console.warn("No autorizado para ver usuarios");
      tablaUsuarios.innerHTML =
        '<tr><td colspan="6">⚠️ Solo administradores pueden ver esta sección</td></tr>';
      return;
    }
    tablaUsuarios.innerHTML =
      '<tr><td colspan="6">🔄 Cargando usuarios...</td></tr>';
    let respuesta = null,
      accionUsada = "";
    try {
      respuesta = await API.peticion("LISTAR_USUARIOS", {}, apiKey);
      accionUsada = "LISTAR_USUARIOS";
      console.log("Respuesta LISTAR_USUARIOS:", respuesta);
    } catch (e) {
      console.log("LISTAR_USUARIOS falló:", e);
    }
    if (!respuesta || !respuesta.success) {
      try {
        respuesta = await API.peticion("OBTENER_USUARIOS", {}, apiKey);
        accionUsada = "OBTENER_USUARIOS";
        console.log("Respuesta OBTENER_USUARIOS:", respuesta);
      } catch (e) {
        console.log("OBTENER_USUARIOS falló:", e);
      }
    }
    if (!respuesta || !respuesta.success) {
      try {
        respuesta = await API.peticion(
          "LISTAR",
          { coleccion: "USUARIOS" },
          apiKey,
        );
        accionUsada = "LISTAR";
        console.log("Respuesta LISTAR:", respuesta);
      } catch (e) {
        console.log("LISTAR falló:", e);
      }
    }
    if (!respuesta || !respuesta.success) {
      tablaUsuarios.innerHTML = `<tr><td colspan="5">❌ No se pudo cargar usuarios. Acción intentada: ${accionUsada}<br>Error: ${respuesta?.error || "Desconocido"}</td></tr>`;
      return;
    }
    let usuarios = [];
    if (
      respuesta.data &&
      respuesta.data.datos &&
      Array.isArray(respuesta.data.datos)
    )
      usuarios = respuesta.data.datos;
    else if (respuesta.datos && Array.isArray(respuesta.datos))
      usuarios = respuesta.datos;
    else if (Array.isArray(respuesta.data)) usuarios = respuesta.data;
    window.__elBarrioUsuariosAdmin = usuarios;
    if (!usuarios || usuarios.length === 0) {
      tablaUsuarios.innerHTML =
        '<td><td colspan="5">📭 No hay usuarios registrados</td></tr>';
      return;
    }
    usuarios.sort((a, b) => {
      const fechaA =
          a.created_at ||
          a.fecha_registro ||
          a.ultimo_acceso ||
          a.fecha_creacion ||
          0,
        fechaB =
          b.created_at ||
          b.fecha_registro ||
          b.ultimo_acceso ||
          b.fecha_creacion ||
          0,
        fechaAObj = fechaA ? new Date(fechaA) : 0,
        fechaBObj = fechaB ? new Date(fechaB) : 0;
      return fechaBObj - fechaAObj;
    });
    const escapeHtml = (str) => {
      if (!str) return "";
      return String(str).replace(/[&<>]/g, (m) =>
        m === "&" ? "&amp;" : m === "<" ? "&lt;" : "&gt;",
      );
    };
    tablaUsuarios.innerHTML = usuarios
      .map((user) => {
        const email = escapeHtml(user.email || ""),
          nombre = escapeHtml(user.nombre || email.split("@")[0]),
          rol = user.rol === "admin" ? "admin" : "usuario",
          activo =
            user.activo === "TRUE" || user.activo === true
              ? "✅ Activo"
              : "❌ Inactivo",
          fechaRegistro = user.created_at || user.fecha_registro || "",
          fechaMostrar = fechaRegistro
            ? new Date(fechaRegistro).toLocaleDateString("es-MX", { timeZone: EL_BARRIO_TIME_ZONE })
            : "—";
        const iniciales = (user.nombre || user.email || "U").trim().split(/\\s+/).slice(0,2).map(parte => parte.charAt(0).toLocaleUpperCase("es-MX")).join("") || "U";
        const estadoBreve = (user.activo === "TRUE" || user.activo === true) ? "Activo" : "Inactivo";
        return `<tr class="fila-usuario-detalle" data-user-id="${escapeHtml(user.id || "")}" tabindex="0" role="button" aria-label="Ver ficha de usuario"><td data-label="Email">${email}${fechaRegistro ? `<br><small style="color:#888;">📅 ${fechaMostrar}</small>` : ""}</td><td data-label="Nombre"><span class="perfil-avatar usuario-monograma" aria-hidden="true">${escapeHtml(iniciales)}</span><span class="usuario-card-nombre">${nombre}</span><span class="usuario-card-meta">${rol === "admin" ? "Administrador" : "Usuario"} · ${estadoBreve}</span></td><td data-label="Rol"><span class="rol-badge ${rol === "admin" ? "rol-admin" : "rol-usuario"}">${rol}</span></td><td data-label="Estado">${activo}</td><td data-label="Acciones"><button type="button" class="accion-btn accion-icono accion-eliminar" title="Eliminar usuario" aria-label="Eliminar usuario" onclick="event.stopPropagation();eliminarUsuario('${user.id}')">🗑️</button></td></tr>`;
      })
      .join("");
    console.log(
      `✅ Cargados ${usuarios.length} usuarios (ordenados del más reciente al más antiguo)`,
    );
  } catch (error) {
    console.error("Error cargando usuarios:", error);
    tablaUsuarios.innerHTML = `<tr><td colspan="5">❌ Error: ${error.message}</td></tr>`;
  }
}

window.eliminarUsuario = async function (id) {
  if (!(await confirmarAdmin("⚠️ ¿Desactivar este usuario? Podrá ser reactivado más tarde."))) return;
  try {
    const apiKey = localStorage.getItem("api_key"),
      usuario = API.getUsuarioActual(),
      resultado = await API.peticion(
        "ELIMINAR_USUARIO",
        { id: id, usuario: usuario },
        apiKey,
      );
    if (resultado && resultado.success) {
      notificarAdmin("✅ Usuario desactivado correctamente");
      await cargarUsuariosAdmin();
    } else throw new Error(resultado?.error || "Error al desactivar usuario");
  } catch (error) {
    console.error("Error:", error);
    notificarAdmin("❌ Error: " + error.message);
  }
};

// ===== Multimedia: Supabase Storage como único proveedor =====
const multimediaConfig = {
  bucket: "media",
  imagenes: {
    mime: ["image/jpeg", "image/png", "image/webp"],
    extensiones: ["jpg", "jpeg", "png", "webp"],
    maxBytes: 10 * 1024 * 1024,
    fuenteMaxBytes: 25 * 1024 * 1024,
    ladoMaximo: 1920,
    calidad: 0.9
  },
  videos: {
    mime: ["video/mp4", "video/webm", "video/quicktime"],
    extensiones: ["mp4", "webm", "mov"],
    maxBytes: 10 * 1024 * 1024,
    objetivoBytes: 9 * 1024 * 1024,
    duracionMaxSegundos: 30,
    fuenteMaxBytes: 250 * 1024 * 1024
  }
};

async function obtenerClienteMultimedia() {
  if (typeof window.obtenerSupabaseClient === "function") return await window.obtenerSupabaseClient();
  const client = window.supabaseClient || window.__elBarrioSupabaseClient;
  if (client) return client;
  throw new Error("No está disponible la conexión con Supabase.");
}

function nombreArchivoSeguro(nombre) {
  return String(nombre || "archivo").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "").slice(0, 100) || "archivo";
}

async function obtenerMetadatosVideo(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  try {
    const metadatos = await new Promise((resolve, reject) => {
      video.onloadedmetadata = () => resolve({
        duracion: video.duration,
        ancho: video.videoWidth,
        alto: video.videoHeight
      });
      video.onerror = () => reject(new Error("No se pudo leer el video. Prueba con MP4, WebM o MOV."));
      video.src = url;
    });
    if (!Number.isFinite(metadatos.duracion) || metadatos.duracion <= 0) throw new Error("El video no tiene una duración válida.");
    return metadatos;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/* Convierte fotografías a WebP y reduce su lado mayor sin salir del navegador. */
async function comprimirImagenEnNavegador(file, elementos) {
  const cfg = multimediaConfig.imagenes;
  if (file.size > cfg.fuenteMaxBytes) throw new Error("La fotografía original supera 25 MB. Reduce su tamaño y vuelve a intentarlo.");

  const url = URL.createObjectURL(file);
  let bitmap = null;
  try {
    let ancho, alto, dibujar;
    if ("createImageBitmap" in window) {
      bitmap = await createImageBitmap(file);
      ancho = bitmap.width;
      alto = bitmap.height;
      dibujar = (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h);
    } else {
      const imagen = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("No se pudo abrir la fotografía. Prueba con JPG, PNG o WebP."));
        img.src = url;
      });
      ancho = imagen.naturalWidth;
      alto = imagen.naturalHeight;
      dibujar = (ctx, w, h) => ctx.drawImage(imagen, 0, 0, w, h);
    }
    if (!ancho || !alto) throw new Error("La fotografía no tiene dimensiones válidas.");

    const escala = Math.min(1, cfg.ladoMaximo / Math.max(ancho, alto));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(ancho * escala));
    canvas.height = Math.max(1, Math.round(alto * escala));
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) throw new Error("No se pudo iniciar el optimizador de imágenes.");
    dibujar(ctx, canvas.width, canvas.height);

    const convertir = calidad => new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("El navegador no pudo optimizar la fotografía.")), "image/webp", calidad);
    });
    let blob = await convertir(cfg.calidad);
    for (const calidad of [0.86, 0.82, 0.78]) {
      if (blob.size <= 1.2 * 1024 * 1024) break;
      blob = await convertir(calidad);
    }
    if (!blob.size) throw new Error("La fotografía optimizada está vacía.");
    if (blob.size > cfg.maxBytes) throw new Error("La fotografía sigue superando 10 MB después de optimizarla. Reduce sus dimensiones y vuelve a intentarlo.");

    // Nunca sustituir una imagen pequeña por una versión WebP más pesada.
    if (blob.size >= file.size && file.size <= cfg.maxBytes) return file;
    const base = nombreArchivoSeguro(file.name.replace(/\.[^.]+$/, ""));
    return new File([blob], base + ".webp", { type: "image/webp", lastModified: Date.now() });
  } finally {
    if (bitmap) bitmap.close?.();
    URL.revokeObjectURL(url);
  }
}

async function comprimirVideoEnNavegador(file, elementos) {
  const cfg = multimediaConfig.videos;
  if (file.size > cfg.fuenteMaxBytes) throw new Error("El archivo original supera 250 MB. Para evitar bloquear tu navegador, reduce primero el video y vuelve a intentarlo.");
  const metadatos = await obtenerMetadatosVideo(file);
  const duracion = metadatos.duracion;
  if (duracion > cfg.duracionMaxSegundos) throw new Error("El video dura " + Math.ceil(duracion) + " segundos. El máximo para El Barrio es 30 segundos; recórtalo y vuelve a intentarlo.");

  // Los videos pequeños y ya preparados para pantalla móvil se conservan.
  // Los archivos 4K/Full HD grandes se normalizan aunque quepan en el límite.
  const resolucionAlta = metadatos.ancho > 1280 || metadatos.alto > 720;
  if (file.size <= 5 * 1024 * 1024 && !resolucionAlta) return file;

  if (!("MediaRecorder" in window) || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("Tu navegador no ofrece compresión de video compatible. Si el archivo ya pesa menos de 10 MB se conservará; de lo contrario, reduce su tamaño y vuelve a intentarlo.");
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error("No se pudo iniciar el compresor de video en este navegador.");
  }

  let raf = 0, canvasStream = null, audioStream = null, recorder = null;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("No se pudo abrir el video para comprimirlo. En iPhone, intenta compartirlo como archivo compatible o reducir su tamaño."));
      video.src = url;
    });

    const escala = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight);
    canvas.width = Math.max(2, Math.round(video.videoWidth * escala / 2) * 2);
    canvas.height = Math.max(2, Math.round(video.videoHeight * escala / 2) * 2);
    canvasStream = canvas.captureStream(24);

    const capturarAudio = video.captureStream || video.webkitCaptureStream;
    if (typeof capturarAudio === "function") {
      try {
        audioStream = capturarAudio.call(video);
        audioStream.getAudioTracks().forEach(track => canvasStream.addTrack(track));
      } catch (_) {
        audioStream = null;
      }
    }

    // Safari/iOS suele ofrecer MP4/H.264, mientras Chromium suele ofrecer WebM.
    const tipos = [
      "video/mp4;codecs=avc1.42E01E",
      "video/mp4",
      "video/webm;codecs=vp8,opus",
      "video/webm;codecs=vp8",
      "video/webm"
    ];
    const mimeType = tipos.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("Este navegador no ofrece un formato de compresión compatible. Reduce el video a menos de 10 MB y vuelve a intentarlo.");

    const bitsObjetivo = cfg.maxBytes * 8 * 0.88;
    const tasaTotal = Math.max(220000, Math.min(900000, Math.floor(bitsObjetivo / Math.max(1, duracion))));
    const tasaAudio = 64000;
    const tasaVideo = Math.max(150000, tasaTotal - tasaAudio);
    const partes = [];
    recorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: tasaVideo, audioBitsPerSecond: tasaAudio });
    const grabacion = new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data && event.data.size) partes.push(event.data); };
      recorder.onerror = () => reject(new Error("Falló la compresión del video en este dispositivo. Reduce el archivo a menos de 10 MB e inténtalo nuevamente."));
      recorder.onstop = () => resolve(new Blob(partes, { type: recorder.mimeType || mimeType }));
    });

    const dibujar = () => {
      if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (!video.ended && !video.paused) raf = requestAnimationFrame(dibujar);
    };
    video.currentTime = 0;
    await video.play();
    dibujar();
    recorder.start(500);
    elementos.vista.innerHTML = "<p>Comprimiendo video en este dispositivo…</p><p style='font-size:12px;opacity:.75'>Máximo 30 segundos · 720p · objetivo menor de 10 MB. No cierres esta ventana.</p>";

    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch (_) {}
        reject(new Error("La compresión tardó demasiado. Reduce el video a menos de 10 MB e inténtalo nuevamente."));
      }, Math.max(20000, (duracion + 12) * 1000));
      video.onended = () => {
        window.clearTimeout(timeout);
        try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch (_) {}
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        try { if (recorder && recorder.state !== "inactive") recorder.stop(); } catch (_) {}
        reject(new Error("Se interrumpió la lectura del video durante la compresión."));
      };
    });

    const blob = await grabacion;
    if (!blob.size) throw new Error("La compresión no produjo un archivo válido.");
    if (blob.size > cfg.maxBytes) throw new Error("El video sigue pesando más de 10 MB después de comprimirlo. Reduce su resolución o duración y vuelve a intentarlo.");
    const tipoFinal = (blob.type || mimeType).toLowerCase();
    const extensionFinal = tipoFinal.includes("mp4") ? "mp4" : "webm";
    return new File([blob], nombreArchivoSeguro(file.name.replace(/\\.[^.]+$/, "")) + "." + extensionFinal, { type: tipoFinal.split(";")[0], lastModified: Date.now() });
  } finally {
    if (raf) cancelAnimationFrame(raf);
    try { video.pause(); } catch (_) {}
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch (_) {} }
    if (canvasStream) canvasStream.getTracks().forEach(track => track.stop());
    if (audioStream) audioStream.getTracks().forEach(track => track.stop());
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

async function subirMultimediaSupabase(file, tipo, modo, elementos) {
  if (!file || elementos.ocupado) return;
  elementos.ocupado = true;
  if (modo === "nuevo") window.__elBarrioSubidaNuevaEnCurso = true;
  if (modo === "edicion") window.__elBarrioSubidaEdicionEnCurso = true;
  const btn = elementos.boton;
  const textoOriginal = btn?.textContent;
  try {
    const cfg = tipo === "imagen" ? multimediaConfig.imagenes : multimediaConfig.videos;
    const extensionOriginal = (file.name.split(".").pop() || "").toLowerCase();
    if (!cfg.mime.includes(file.type.toLowerCase())) {
      throw new Error(tipo === "imagen" ? "Formato no permitido. Usa JPG, PNG o WebP." : "Formato no permitido. Usa MP4, WebM o MOV.");
    }
    if (!cfg.extensiones.includes(extensionOriginal)) throw new Error("La extensión del archivo no está permitida.");
    if (file.size <= 0) throw new Error("El archivo está vacío o no es válido.");
    if (tipo === "imagen" && file.size > cfg.fuenteMaxBytes) throw new Error("La fotografía original supera 25 MB.");
    if (tipo === "video" && file.size > multimediaConfig.videos.fuenteMaxBytes) throw new Error("El archivo original supera 250 MB. Para evitar bloquear tu navegador, reduce primero el video y vuelve a intentarlo.");

    let archivoSubida = file;
    if (tipo === "imagen") {
      if (btn) { btn.disabled = true; btn.textContent = "Optimizando imagen…"; }
      elementos.vista.innerHTML = "<p>Optimizando fotografía para una carga más rápida…</p>";
      archivoSubida = await comprimirImagenEnNavegador(file, elementos);
    } else {
      if (btn) { btn.disabled = true; btn.textContent = "Preparando video…"; }
      elementos.vista.innerHTML = "<p>Revisando duración y tamaño del video…</p>";
      try {
        archivoSubida = await comprimirVideoEnNavegador(file, elementos);
      } catch (errorCompresion) {
        // En navegadores móviles sin captura de video, no bloquear un archivo
        // que ya respeta el límite de Storage; se conserva sin normalizar.
        if (file.size <= multimediaConfig.videos.maxBytes) {
          console.warn("Se conserva el video original porque este navegador no pudo normalizarlo:", errorCompresion);
          archivoSubida = file;
        } else {
          throw errorCompresion;
        }
      }
      if (archivoSubida.size > multimediaConfig.videos.maxBytes) throw new Error("El video final no puede superar 10 MB.");
    }

    const client = await obtenerClienteMultimedia();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    const uid = authData?.user?.id;
    if (!uid) throw new Error("La sesión de Supabase expiró. Inicia sesión nuevamente.");

    const avisoId = modo === "edicion" ? String(document.getElementById("edit-id")?.value || "").trim() : "nuevo";
    if (modo === "edicion" && !avisoId) throw new Error("No se encontró el ID del aviso que estás editando.");

    if (btn) { btn.disabled = true; btn.textContent = "Subiendo a Supabase…"; }
    elementos.vista.innerHTML = "<p>Subiendo archivo a Supabase…</p>";
    const extension = archivoSubida !== file
      ? (archivoSubida.type.includes("webp") ? "webp" : archivoSubida.type.includes("mp4") ? "mp4" : "webm")
      : extensionOriginal;
    const base = nombreArchivoSeguro(file.name.replace(/\.[^.]+$/, ""));
    const ruta = "avisos/" + uid + "/" + avisoId + "/" + Date.now() + "-" + base + "." + extension;

    const { error: uploadError } = await client.storage.from(multimediaConfig.bucket).upload(ruta, archivoSubida, {
      cacheControl: "31536000", contentType: archivoSubida.type.toLowerCase(), upsert: false
    });
    if (uploadError) throw uploadError;

    // En un aviso nuevo el archivo queda provisional hasta guardar la publicación.
    if (modo === "nuevo") {
      window.__elBarrioMultimediaPendienteNuevo = window.__elBarrioMultimediaPendienteNuevo || [];
      window.__elBarrioMultimediaPendienteNuevo.push(ruta);
    } else if (modo === "edicion") {
      window.__elBarrioMultimediaPendienteEdicion = window.__elBarrioMultimediaPendienteEdicion || [];
      window.__elBarrioMultimediaPendienteEdicion.push(ruta);
    }

    const { data: publicData } = client.storage.from(multimediaConfig.bucket).getPublicUrl(ruta);
    const url = publicData?.publicUrl;
    if (!url) throw new Error("Supabase no devolvió la URL pública del archivo.");

    elementos.campoImagen.value = tipo === "imagen" ? url : "";
    elementos.campoVideo.value = tipo === "video" ? url : "";
    const reduccion = file.size > archivoSubida.size
      ? " · " + Math.round((1 - archivoSubida.size / file.size) * 100) + "% menos"
      : "";
    elementos.vista.innerHTML = tipo === "imagen"
      ? '<img src="' + url + '" alt="Imagen optimizada" style="max-width:100%;max-height:180px;border-radius:12px;object-fit:contain;"><p style="color:green;font-size:12px;">Imagen lista (' + (archivoSubida.size / 1024).toFixed(0) + ' KB' + reduccion + '). Guarda el aviso para conservarla.</p>'
      : '<video src="' + url + '" controls playsinline style="max-width:100%;max-height:180px;border-radius:12px;"></video><p style="color:green;font-size:12px;">Video preparado (' + (archivoSubida.size / 1024 / 1024).toFixed(2) + ' MB' + reduccion + '). Guarda el aviso para conservar el enlace.</p>';
    if (window.API?.mostrarExito) API.mostrarExito("Archivo subido correctamente a Supabase.");
    console.log("Multimedia subida a Supabase:", { tipo, ruta, bytes: archivoSubida.size });
  } catch (error) {
    console.error("Error subiendo multimedia a Supabase:", error);
    const mensaje = error?.message || String(error);
    const p = document.createElement("p");
    p.style.cssText = "color:#b42318;font-size:12px;";
    p.textContent = "No se pudo subir a Supabase: " + mensaje;
    elementos.vista?.appendChild(p);
    if (window.API?.mostrarError) API.mostrarError(mensaje);
    else notificarAdmin("No se pudo subir el archivo a Supabase: " + mensaje);
  } finally {
    elementos.ocupado = false;
    if (modo === "nuevo") window.__elBarrioSubidaNuevaEnCurso = false;
    if (modo === "edicion") window.__elBarrioSubidaEdicionEnCurso = false;
    if (btn) { btn.disabled = false; btn.textContent = textoOriginal || (tipo === "imagen" ? "Imagen" : "Video"); }
    if (elementos.input) elementos.input.value = "";
  }
}
window.__elBarrioMultimediaPendienteNuevo = window.__elBarrioMultimediaPendienteNuevo || [];
window.__elBarrioMultimediaPendienteEdicion = window.__elBarrioMultimediaPendienteEdicion || [];

async function limpiarRutasMultimediaPendientes(rutas, etiqueta) {
  const lista = [...new Set(rutas || [])];
  if (!lista.length) return true;
  try {
    const client = await obtenerClienteMultimedia();
    const { data, error } = await client.storage.from(multimediaConfig.bucket).remove(lista);
    if (error) throw error;
    if (!Array.isArray(data) || data.length < lista.length) {
      throw new Error("Supabase no confirmó la eliminación de todos los archivos provisionales.");
    }
    console.log(etiqueta + " eliminada:", lista);
    return true;
  } catch (error) {
    console.error("No se pudo limpiar " + etiqueta + ":", error);
    notificarAdmin("No se pudo limpiar multimedia provisional: " + (error?.message || error), "error");
    return false;
  }
}

async function limpiarMultimediaPendienteNuevo() {
  const rutas = [...new Set(window.__elBarrioMultimediaPendienteNuevo || [])];
  const limpio = await limpiarRutasMultimediaPendientes(rutas, "multimedia provisional de publicación nueva");
  if (limpio) window.__elBarrioMultimediaPendienteNuevo = [];
  return limpio;
}

async function limpiarMultimediaPendienteEdicion() {
  if (window.__elBarrioSubidaEdicionEnCurso) return false;
  const rutas = [...new Set(window.__elBarrioMultimediaPendienteEdicion || [])];
  const limpio = await limpiarRutasMultimediaPendientes(rutas, "multimedia provisional de edición");
  if (limpio) window.__elBarrioMultimediaPendienteEdicion = [];
  return limpio;
}

document.getElementById("cancelar")?.addEventListener("click", async () => {
  if (window.__elBarrioSubidaNuevaEnCurso) {
    notificarAdmin("Espera a que termine la carga del archivo antes de cancelar.");
    return;
  }
  const form = document.getElementById("form-aviso");
  const boton = document.getElementById("cancelar");
  if (boton) { boton.disabled = true; boton.textContent = "Limpiando…"; }
  const limpio = await limpiarMultimediaPendienteNuevo();
  if (form) form.reset();
  const vista = document.getElementById("vista-previa-multimedia");
  if (vista) vista.innerHTML = "";
  const input = document.getElementById("archivo-multimedia");
  if (input) input.value = "";
  if (boton) { boton.disabled = false; boton.textContent = "Cancelar"; }
  if (limpio) notificarAdmin("Formulario cancelado. No quedó multimedia provisional en Storage.");
});

function conectarControlesMultimedia(config) {
  const { input, botonImagen, botonVideo, vista, campoImagen, campoVideo, modo } = config;
  if (!input || !botonImagen || !botonVideo || !vista || !campoImagen || !campoVideo) return;
  const estado = { ocupado: false, boton: null, vista, campoImagen, campoVideo, input };
  const seleccionar = (tipo, boton, accept) => event => {
    event.preventDefault();
    if (estado.ocupado) return;
    estado.boton = boton;
    input.accept = accept;
    input.dataset.tipoMultimedia = tipo;
    input.click();
  };
  botonImagen.addEventListener("click", seleccionar("imagen", botonImagen, "image/jpeg,image/png,image/webp"));
  botonVideo.addEventListener("click", seleccionar("video", botonVideo, "video/mp4,video/webm,video/quicktime"));
  input.addEventListener("change", async () => {
    const file = input.files?.[0], tipo = input.dataset.tipoMultimedia;
    if (!file || !tipo || estado.ocupado) return;
    if (modo === "nuevo") {
      const limpio = await limpiarMultimediaPendienteNuevo();
      if (!limpio) return;
    } else if (modo === "edicion") {
      const limpio = await limpiarMultimediaPendienteEdicion();
      if (!limpio) return;
    }
    campoImagen.value = ""; campoVideo.value = "";
    await subirMultimediaSupabase(file, tipo, modo, estado);
  });
}

conectarControlesMultimedia({
  input: document.getElementById("archivo-multimedia"), botonImagen: document.getElementById("btn-seleccionar-imagen"),
  botonVideo: document.getElementById("btn-seleccionar-video"), vista: document.getElementById("vista-previa-multimedia"),
  campoImagen: document.getElementById("imagen_url"), campoVideo: document.getElementById("video_url"), modo: "nuevo"
});
conectarControlesMultimedia({
  input: document.getElementById("edit-archivo-multimedia"), botonImagen: document.getElementById("edit-btn-imagen"),
  botonVideo: document.getElementById("edit-btn-video"), vista: document.getElementById("edit-vista-previa"),
  campoImagen: document.getElementById("edit-imagen_url"), campoVideo: document.getElementById("edit-video_url"), modo: "edicion"
});
// ===== Fin de multimedia Supabase =====

// La categoría se valida contra los permisos vigentes del usuario y en Supabase.
(function actualizarHeaderForce() {
  const usuario = API.getUsuarioActual();
  if (usuario && window.actualizarHeaderPorSesion)
    setTimeout(() => {
      window.actualizarHeaderPorSesion();
    }, 100);
})();
function abrirModalCategorias() {
  const modal = document.getElementById("modalCategorias");
  if (modal) {
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  } else console.warn("Modal no encontrado");
}
function cerrarModalCategorias() {
  const modal = document.getElementById("modalCategorias");
  if (modal) {
    modal.style.display = "none";
    document.body.style.overflow = "";
  }
}
document.addEventListener("click", function (event) {
  const modal = document.getElementById("modalCategorias");
  if (modal && modal.style.display === "flex" && event.target === modal)
    cerrarModalCategorias();
});
let busquedaActual = "",
  avisosOriginales = [],
  usuariosOriginales = [];
function buscarEnAviso(aviso, termino) {
  const texto = termino.toLowerCase(),
    campos = [
      aviso.titulo,
      aviso.contenido,
      aviso.categoria,
      aviso.contacto,
      aviso.ubicacion,
      aviso.id,
      aviso.created_by,
      aviso.email,
      aviso.status,
      aviso.fecha_evento,
    ];
  return campos.some(
    (campo) => campo && campo.toString().toLowerCase().includes(texto),
  );
}
function buscarEnUsuario(usuario, termino) {
  const texto = termino.toLowerCase(),
    campos = [
      usuario.email,
      usuario.nombre,
      usuario.rol,
      usuario.id,
      usuario.telefono,
      usuario.direccion,
    ];
  return campos.some(
    (campo) => campo && campo.toString().toLowerCase().includes(texto),
  );
}
function actualizarResultadosBusqueda(texto, total) {
  const resultadosDiv = document.getElementById("resultados-busqueda");
  if (!resultadosDiv) return;
  if (texto && total !== undefined) {
    resultadosDiv.innerHTML = `<span>🔍 ${total} resultado${total !== 1 ? "s" : ""} encontrado${total !== 1 ? "s" : ""} para "${escapeHTML(texto)}"</span>`;
    resultadosDiv.style.display = "block";
  } else resultadosDiv.style.display = "none";
}
function aplicarBusqueda() {
  const input = document.getElementById("buscadorAdmin");
  if (!input) return;
  const texto = input.value.trim();
  busquedaActual = texto;
  const limpiarBtn = document.getElementById("limpiarBusqueda");
  if (limpiarBtn) limpiarBtn.style.display = texto ? "block" : "none";
  const tabActivo = document.querySelector(".tab.activo"),
    esTabAvisos = tabActivo && tabActivo.id === "tab-lista",
    esTabUsuarios = tabActivo && tabActivo.id === "tab-usuarios";
  if (!texto) {
    if (esTabAvisos && avisosOriginales.length) {
      todosLosAvisos = [...avisosOriginales];
      renderizarTablaAvisos();
    }
    if (esTabUsuarios && usuariosOriginales.length)
      awaitOriginalCargarUsuarios();
    actualizarResultadosBusqueda("", 0);
    return;
  }
  if (esTabAvisos && avisosOriginales.length) {
    const avisosFiltrados = avisosOriginales.filter((a) =>
      buscarEnAviso(a, texto),
    );
    todosLosAvisos = [...avisosFiltrados];
    renderizarTablaAvisos();
    actualizarResultadosBusqueda(texto, avisosFiltrados.length);
  } else if (esTabUsuarios && usuariosOriginales.length) {
    const usuariosFiltrados = usuariosOriginales.filter((u) =>
        buscarEnUsuario(u, texto),
      ),
      tablaUsuarios = document.getElementById("tabla-usuarios-cuerpo");
    if (tablaUsuarios) {
      if (usuariosFiltrados.length === 0)
        tablaUsuarios.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px;">🔍 No se encontraron usuarios que coincidan con "${escapeHTML(texto)}"</td></tr>`;
      else {
        const escapeHtml = (str) => {
          if (!str) return "";
          return String(str).replace(/[&<>]/g, (m) =>
            m === "&" ? "&amp;" : m === "<" ? "&lt;" : "&gt;",
          );
        };
        tablaUsuarios.innerHTML = usuariosFiltrados
          .map(
            (user) =>
              `<tr class="fila-usuario-detalle" data-user-id="${escapeHtml(user.id || "")}" tabindex="0" role="button" aria-label="Ver ficha de usuario"><td data-label="Email">${escapeHtml(user.email || "")}</td><td data-label="Nombre">${escapeHtml(user.nombre || "")}</td><td data-label="Rol"><span class="rol-badge ${user.rol === "admin" ? "rol-admin" : "rol-usuario"}">${user.rol || "usuario"}</span></td><td data-label="Estado">${user.activo === "TRUE" || user.activo === true ? "✅ Activo" : "❌ Inactivo"}</td><td data-label="Acciones"><button type="button" class="accion-btn accion-icono accion-eliminar" title="Eliminar usuario" aria-label="Eliminar usuario" onclick="event.stopPropagation();eliminarUsuario('${user.id}')">🗑️</button></td></tr>`,
          )
          .join("");
      }
    }
    actualizarResultadosBusqueda(texto, usuariosFiltrados.length);
  }
}
function limpiarBusqueda() {
  const input = document.getElementById("buscadorAdmin");
  if (input) {
    input.value = "";
    aplicarBusqueda();
  }
}

function guardarCopiasOriginales() {
  if (todosLosAvisos.length && avisosOriginales.length === 0)
    avisosOriginales = [...todosLosAvisos];
  const tabla = document.getElementById("tabla-usuarios-cuerpo");
  if (tabla && usuariosOriginales.length === 0) {
    const filas = tabla.querySelectorAll("tr"),
      usuarios = [];
    for (let i = 0; i < filas.length; i++) {
      const celdas = filas[i].querySelectorAll("td");
      if (celdas.length >= 5 && !filas[i].querySelector("td[colspan]"))
        usuarios.push({
          email: celdas[0]?.textContent?.split("📅")[0]?.trim() || "",
          nombre: celdas[1]?.textContent || "",
          rol: celdas[2]?.textContent?.includes("admin") ? "admin" : "usuario",
          activo: celdas[3]?.textContent?.includes("Activo") ? "TRUE" : "FALSE",
          id:
            celdas[4]
              ?.querySelector("button")
              ?.getAttribute("onclick")
              ?.match(/'([^']+)'/)?.[1] || "",
        });
    }
    if (usuarios.length) usuariosOriginales = usuarios;
  }
}
async function awaitOriginalCargarUsuarios() {
  if (usuariosOriginales.length) {
    const tablaUsuarios = document.getElementById("tabla-usuarios-cuerpo");
    if (tablaUsuarios) {
      const escapeHtml = (str) => {
        if (!str) return "";
        return String(str).replace(/[&<>]/g, (m) =>
          m === "&" ? "&amp;" : m === "<" ? "&lt;" : "&gt;",
        );
      };
      tablaUsuarios.innerHTML = usuariosOriginales
        .map(
          (user) =>
            `<tr class="fila-usuario-detalle" data-user-id="${escapeHtml(user.id || "")}" tabindex="0" role="button" aria-label="Ver ficha de usuario"><td data-label="Email">${escapeHtml(user.email || "")}</td><td data-label="Nombre">${escapeHtml(user.nombre || "")}</td><td data-label="Rol"><span class="rol-badge ${user.rol === "admin" ? "rol-admin" : "rol-usuario"}">${user.rol || "usuario"}</span></td><td data-label="Estado">${user.activo === "TRUE" || user.activo === true ? "✅ Activo" : "❌ Inactivo"}</td><td data-label="Acciones"><button type="button" class="accion-btn accion-icono accion-eliminar" title="Eliminar usuario" aria-label="Eliminar usuario" onclick="event.stopPropagation();eliminarUsuario('${user.id}')">🗑️</button></td></tr>`,
        )
        .join("");
    }
  } else await cargarUsuariosAdmin();
}
function inicializarBuscador() {
  const input = document.getElementById("buscadorAdmin");
  if (!input) return;
  const nuevoInput = input.cloneNode(true);
  input.parentNode.replaceChild(nuevoInput, input);
  nuevoInput.addEventListener("input", aplicarBusqueda);
  nuevoInput.addEventListener("keyup", (e) => {
    if (e.key === "Escape") limpiarBusqueda();
  });
  const limpiarBtn = document.getElementById("limpiarBusqueda");
  if (limpiarBtn) {
    const nuevoBtn = limpiarBtn.cloneNode(true);
    limpiarBtn.parentNode.replaceChild(nuevoBtn, limpiarBtn);
    nuevoBtn.addEventListener("click", limpiarBusqueda);
  }
}
const originalCargarAvisos = window.cargarAvisosParaAdmin;
window.cargarAvisosParaAdmin = async function () {
  await originalCargarAvisos();
  if (todosLosAvisos.length && avisosOriginales.length === 0)
    avisosOriginales = [...todosLosAvisos];
  inicializarBuscador();
};
const originalCargarUsuariosGlobal = window.cargarUsuariosAdmin;
window.cargarUsuariosAdmin = async function () {
  await originalCargarUsuariosGlobal();
  setTimeout(guardarCopiasOriginales, 300);
};
function controlarVisibilidadBuscador() {
  const buscador = document.querySelector(".buscador-universal");
  if (!buscador) return;
  const tabActivo = document.querySelector(".tab.activo"),
    esVisible =
      tabActivo &&
      (tabActivo.id === "tab-lista" || tabActivo.id === "tab-usuarios");
  buscador.style.display = esVisible ? "block" : "none";
  if (!esVisible) {
    const input = document.getElementById("buscadorAdmin");
    if (input && input.value.trim()) {
      input.value = "";
      aplicarBusqueda();
    }
  }
}
const observer = new MutationObserver(() => {
  controlarVisibilidadBuscador();
});
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    agregarResultadosDiv();
    inicializarBuscador();
    controlarVisibilidadBuscador();
    const tabs = document.querySelectorAll(".tab");
    tabs.forEach((tab) =>
      observer.observe(tab, { attributes: true, attributeFilter: ["class"] }),
    );
    document.querySelectorAll(".filtro").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(() => {
          controlarVisibilidadBuscador();
          guardarCopiasOriginales();
        }, 100);
      });
    });
  }, 500);
});
function agregarResultadosDiv() {
  if (!document.getElementById("resultados-busqueda")) {
    const wrapper = document.querySelector(".buscador-universal");
    if (wrapper) {
      const div = document.createElement("div");
      div.id = "resultados-busqueda";
      div.className = "resultados-busqueda";
      wrapper.appendChild(div);
    }
  }
}
(function controlarBuscadorPorPestana() {
  const buscador = document.querySelector(".buscador-universal");
  if (!buscador) return;
  function actualizarBuscador() {
    const tabActivo = document.querySelector(".tab.activo");
    const esAvisos = tabActivo && tabActivo.id === "tab-lista",
      esUsuarios = tabActivo && tabActivo.id === "tab-usuarios";
    buscador.style.display = esAvisos || esUsuarios ? "block" : "none";
  }
  document
    .querySelectorAll(".filtro")
    .forEach((btn) =>
      btn.addEventListener("click", () => setTimeout(actualizarBuscador, 50)),
    );
  actualizarBuscador();
})();
// ===== FIN JAVASCRIPT MIGRADO DESDE admin.html =====
