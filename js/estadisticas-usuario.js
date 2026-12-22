// ============================================================
// COMPATIBILIDAD ADMIN
// ============================================================
(function () {
    'use strict';
    const usuarioActual = () => {
        try { return JSON.parse(localStorage.getItem('usuario') || 'null'); } catch (_) { return null; }
    };
    const esAdmin = () => String(usuarioActual()?.rol || '').toLowerCase() === 'admin';

    if (!esAdmin() && typeof window.cargarUsuariosAdmin === 'function' && !window.cargarUsuariosAdmin.__elBarrioNormalGuard) {
        const original = window.cargarUsuariosAdmin;
        const guard = function () {
            if (!esAdmin()) return Promise.resolve();
            return original.apply(this, arguments);
        };
        guard.__elBarrioNormalGuard = true;
        window.cargarUsuariosAdmin = guard;
    }

    function protegerFecha() {
        const campo = document.getElementById('edit-fecha_evento');
        if (!campo || campo.type !== 'date' || campo.dataset.elBarrioFechaGuard === '1') return;
        const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (!descriptor?.get || !descriptor?.set) return;
        Object.defineProperty(campo, 'value', {
            configurable: true,
            enumerable: descriptor.enumerable,
            get() { return descriptor.get.call(this); },
            set(valor) {
                const normalizado = typeof valor === 'string' && valor.includes('T') ? valor.split('T')[0] : valor;
                descriptor.set.call(this, normalizado);
            }
        });
        campo.dataset.elBarrioFechaGuard = '1';
    }
    protegerFecha();
    new MutationObserver(protegerFecha).observe(document.documentElement, { childList: true, subtree: true });

    // El módulo de multimedia se carga desde aquí porque este archivo ya está
    // cargado en admin.html después de la autenticación.
    function cargarMultimediaEdicion() {
        if (!/\/admin\.html$/i.test(window.location.pathname)) return;
        if (document.querySelector('script[data-el-barrio-admin-multimedia="1"]')) return;
        const script = document.createElement('script');
        script.src = '/js/admin-multimedia-fix.js?v=20260904-1';
        script.async = true;
        script.dataset.elBarrioAdminMultimedia = '1';
        script.onerror = () => console.warn('No se pudo cargar el módulo de multimedia para edición.');
        document.head.appendChild(script);
    }
    cargarMultimediaEdicion();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', cargarMultimediaEdicion, { once: true });
    }
})();

// ============================================================
// ESTADÍSTICAS PERSONALES DEL USUARIO
// ============================================================
(function () {
    if (window.__ELBARRIO_ESTADISTICAS_USUARIO__) return;
    if (!/\/admin\.html$/i.test(window.location.pathname)) return;
    window.__ELBARRIO_ESTADISTICAS_USUARIO__ = true;
    let cargaEnCurso = false;

    const numero = v => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
    };
    const escapar = v => {
        const d = document.createElement('div');
        d.textContent = v == null ? '' : String(v);
        return d.innerHTML;
    };
    const escaparAtributo = valor => escapar(valor).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const fechaClave = valor => {
        const d = new Date(valor);
        if (Number.isNaN(d.getTime())) return null;
        const partes = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Bahia_Banderas',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(d).reduce((o, p) => (o[p.type] = p.value, o), {});
        return `${partes.year}-${partes.month}-${partes.day}`;
    };
    const formatoNumero = v => numero(v).toLocaleString('es-MX');
    function obtenerUsuario() {
        try { const raw = localStorage.getItem('usuario'); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
    }
    function esUsuarioNormal(usuario) { return !!usuario && !!usuario.id; }

    function instalarEstilos() {
        if (document.getElementById('estilos-estadisticas-usuario')) return;
        const style = document.createElement('style');
        style.id = 'estilos-estadisticas-usuario';
        style.textContent = `
            .estadisticas-usuario-footer{width:100%;margin:1.35rem 0 0;padding:1.25rem 0 0;border-top:1px solid rgba(44,62,80,.14);color:#2c3e50}
            .estadisticas-usuario-footer .eu-cabecera{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap;margin-bottom:1rem}
            .estadisticas-usuario-footer h2{margin:0 0 .25rem;color:#2c3e50;font:750 1.05rem Manrope,sans-serif}
            .estadisticas-usuario-footer .eu-sub{margin:0;color:#718092;font-size:.78rem}
            .estadisticas-usuario-footer .eu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:.65rem;margin-bottom:1rem}
            .estadisticas-usuario-footer .eu-card{min-width:0;padding:.8rem;border-radius:.75rem;background:rgba(255,255,255,.9);border:1px solid #e0e8ee;box-shadow:0 3px 12px rgba(35,55,75,.035)}
            .estadisticas-usuario-footer .eu-label{display:block;color:#718092;font-size:.65rem;margin-bottom:.25rem;text-transform:uppercase;letter-spacing:.035em}
            .estadisticas-usuario-footer .eu-value{display:block;color:#2c3e50;font:800 1.22rem/1.2 Manrope,sans-serif;font-variant-numeric:tabular-nums}
            .estadisticas-usuario-footer .eu-panel{margin-top:.75rem;padding:.9rem;border-radius:.8rem;background:rgba(255,255,255,.88);border:1px solid #e0e8ee}
            .estadisticas-usuario-footer .eu-panel h3{margin:0 0 .65rem;color:#34495e;font:750 .82rem Manrope,sans-serif}
            .estadisticas-usuario-footer .eu-chart-wrap{width:100%;overflow:hidden}
            .estadisticas-usuario-footer canvas{display:block;width:100%;height:170px}
            .estadisticas-usuario-footer .eu-tabla-wrap{
                max-height:360px;
                overflow-y:auto;
                overflow-x:auto;
                overscroll-behavior:contain;
                scrollbar-gutter:stable;
                border-radius:9px;
            }
            .estadisticas-usuario-footer table{width:100%;border-collapse:separate;border-spacing:0;font-size:.74rem;color:#40566b}
            .estadisticas-usuario-footer thead th{
                position:sticky;
                top:0;
                z-index:2;
                text-align:left;
                background:#edf3f7;
                color:#52697d;
                padding:.55rem;
                white-space:nowrap;
                font-weight:700;
            }
            .estadisticas-usuario-footer td{padding:.55rem;border-top:1px solid #e8edf2;vertical-align:middle}
            .estadisticas-usuario-footer tbody tr:hover{background:#f7fafc}
            .estadisticas-usuario-footer .eu-num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
            .estadisticas-usuario-footer .eu-estado{font-size:.66rem;font-weight:700;padding:.18rem .45rem;border-radius:999px;background:#e5f3e9;color:#287346}
            .estadisticas-usuario-footer .eu-estado.pendiente{background:#fff3d8;color:#8b641f}
            .estadisticas-usuario-footer .eu-estado.rechazado{background:#fbe9e7;color:#a33b32}
            .estadisticas-usuario-footer .eu-aviso-cell{display:flex;align-items:center;gap:.65rem;min-width:220px}
            .estadisticas-usuario-footer .eu-miniatura{width:46px;height:46px;flex:0 0 46px;object-fit:cover;border-radius:8px;border:1px solid #dce5ec;background:#f1f5f8}
            .estadisticas-usuario-footer .eu-miniatura-vacia{width:46px;height:46px;flex:0 0 46px;display:grid;place-items:center;border-radius:8px;background:#edf3f7;color:#8193a3;font-size:1.15rem}
            .estadisticas-usuario-footer th[title]{text-align:center;font-size:1rem}
            .estadisticas-usuario-footer .eu-vacio{color:#718092;padding:1rem 0;text-align:center}
            @media(max-width:600px){
                .estadisticas-usuario-footer{padding-top:.9rem}
                .estadisticas-usuario-footer .eu-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem}
                .estadisticas-usuario-footer .eu-card{padding:.7rem}
                .estadisticas-usuario-footer .eu-value{font-size:1.08rem}
                .estadisticas-usuario-footer .eu-tabla-wrap{max-height:48vh}
            }
        `;
        document.head.appendChild(style);
    }

    function crearContenedor(usuario, footer) {
        let section = document.getElementById('estadisticas-usuario');
        if (section) return section;
        section = document.createElement('section');
        section.id = 'estadisticas-usuario';
        section.className = 'estadisticas-usuario-footer';
        section.innerHTML = `
            <div class="eu-cabecera"><div><h2>Mis estadísticas</h2><p class="eu-sub">Rendimiento de los avisos publicados por ${escapar(usuario.nombre || 'usuario')}</p></div></div>
            <div class="eu-grid">
                <div class="eu-card"><span class="eu-label">Mis avisos</span><strong class="eu-value" id="eu-total-avisos">—</strong></div>
                <div class="eu-card"><span class="eu-label">Avisos activos</span><strong class="eu-value" id="eu-activos">—</strong></div>
                <div class="eu-card"><span class="eu-label">Vistas totales</span><strong class="eu-value" id="eu-vistas">—</strong></div>
                <div class="eu-card"><span class="eu-label">Votos positivos</span><strong class="eu-value" id="eu-positivos">—</strong></div>
                <div class="eu-card"><span class="eu-label">Votos negativos</span><strong class="eu-value" id="eu-negativos">—</strong></div>
                <div class="eu-card"><span class="eu-label">Comentarios</span><strong class="eu-value" id="eu-comentarios">—</strong></div>
                <div class="eu-card"><span class="eu-label">Interacciones</span><strong class="eu-value" id="eu-interacciones">—</strong></div>
            </div>
            <div class="eu-panel"><h3>Publicaciones de los últimos 30 días</h3><div class="eu-chart-wrap"><canvas id="eu-chart"></canvas></div></div>
            <div class="eu-panel"><h3>Rendimiento por aviso</h3><div class="eu-tabla-wrap"><table><thead><tr><th scope="col" title="Aviso" aria-label="Aviso">📣</th><th scope="col" title="Estado" aria-label="Estado">🚦</th><th scope="col" class="eu-num" title="Efectividad" aria-label="Efectividad">🎯</th><th scope="col" class="eu-num" title="Vistas" aria-label="Vistas">👁️</th><th scope="col" class="eu-num" title="Votos positivos" aria-label="Votos positivos">👍</th><th scope="col" class="eu-num" title="Votos negativos" aria-label="Votos negativos">👎</th><th scope="col" class="eu-num" title="Comentarios" aria-label="Comentarios">💬</th><th scope="col" class="eu-num" title="Interacciones" aria-label="Interacciones">⚡</th></tr></thead><tbody id="eu-tabla-cuerpo"><tr><td colspan="8" class="eu-vacio">Cargando estadísticas...</td></tr></tbody></table></div></div>`;
        const nota = footer.querySelector('.dashboard-footnote');
        if (nota) footer.insertBefore(section, nota);
        else footer.appendChild(section);
        return section;
    }

    function dibujarGrafica(avisos) {
        const canvas = document.getElementById('eu-chart'); if (!canvas) return;
        const rect=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1,w=Math.max(320,Math.floor(rect.width||700)),h=170;
        canvas.width=w*ratio;canvas.height=h*ratio;const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
        const partesHoy = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Bahia_Banderas', year: 'numeric', month: '2-digit', day: '2-digit'
        }).format(new Date()).split('-').map(Number);
        const dias=[],hoy=new Date(Date.UTC(partesHoy[0],partesHoy[1]-1,partesHoy[2]));
        for(let i=29;i>=0;i--){const d=new Date(hoy);d.setUTCDate(hoy.getUTCDate()-i);dias.push(d);}
        const conteo=new Map();avisos.forEach(a=>{const k=fechaClave(a.created_at);if(k)conteo.set(k,(conteo.get(k)||0)+1);});
        const valores=dias.map(d=>conteo.get(fechaClave(d))||0),maxValor=Math.max(0,...valores),pasos=Math.max(1,Math.min(4,maxValor)),salto=maxValor<=4?1:Math.ceil(maxValor/4),max=Math.max(1,salto*pasos),pad={l:36,r:12,t:12,b:30},cw=w-pad.l-pad.r,ch=h-pad.t-pad.b;
        ctx.font='10px system-ui';ctx.textAlign='right';ctx.textBaseline='middle';for(let i=0;i<=pasos;i++){const y=pad.t+ch-ch*i/pasos,valor=salto*i;ctx.strokeStyle='rgba(44,62,80,.12)';ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillStyle='#718092';ctx.fillText(String(valor),pad.l-6,y);}
        const puntos=valores.map((v,i)=>({x:pad.l+cw*i/(dias.length-1),y:pad.t+ch-(v/max)*ch}));ctx.strokeStyle='#f5b042';ctx.lineWidth=3;ctx.beginPath();puntos.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.fillStyle='#f5b042';puntos.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();});
        ctx.fillStyle='#718092';ctx.textAlign='center';ctx.textBaseline='top';dias.forEach((d,i)=>{if(i%5===0||i===dias.length-1){const x=pad.l+cw*i/(dias.length-1);ctx.fillText(d.toLocaleDateString('es-MX',{day:'2-digit',month:'2-digit',timeZone:'UTC'}),x,h-pad.b+7);}});
    }

    async function cargar() {
        const usuario=obtenerUsuario();
        if(!esUsuarioNormal(usuario))return;
        instalarEstilos();
        const panel=document.getElementById('tab-mis-estadisticas');
        if(!panel)return;
        crearContenedor(usuario,panel);
        if (cargaEnCurso) return;
        cargaEnCurso = true;
        try {
            if(typeof window.obtenerMetricasDashboard!=='function')throw new Error('Servicio central de métricas no disponible');
            const metricas=await window.obtenerMetricasDashboard();
            const personal=metricas.personal||{};
            const lista=Array.isArray(personal.avisos)?personal.avisos:[];
            const positivos=numero(personal.likes);
            const negativos=numero(personal.dislikes);
            const comentarios=numero(personal.comentarios);
            const vistas=numero(personal.vistas);
            const interacciones=positivos+negativos+comentarios;
            document.getElementById('eu-total-avisos').textContent=formatoNumero(personal.publicaciones);
            document.getElementById('eu-activos').textContent=formatoNumero(personal.publicaciones_activas);
            document.getElementById('eu-vistas').textContent=formatoNumero(vistas);
            document.getElementById('eu-positivos').textContent=formatoNumero(positivos);
            document.getElementById('eu-negativos').textContent=formatoNumero(negativos);
            document.getElementById('eu-comentarios').textContent=formatoNumero(comentarios);
            document.getElementById('eu-interacciones').textContent=formatoNumero(interacciones);
            dibujarGrafica(lista);
            const tbody=document.getElementById('eu-tabla-cuerpo');
            if(!lista.length){
                tbody.innerHTML='<tr><td colspan="8" class="eu-vacio">Todavía no tienes publicaciones.</td></tr>';
                return;
            }
            const ordenados=lista.map(a=>{
                const likes=numero(a.likes),dislikes=numero(a.dislikes),comentariosAviso=numero(a.comentarios);
                const vistasAviso=Math.max(0,numero(a.vistas));
                const inter=likes+dislikes+comentariosAviso;
                const efectividad=vistasAviso>0?((likes+comentariosAviso)/vistasAviso)*100:0;
                return {aviso:a,likes,dislikes,comentariosAviso,vistas:vistasAviso,inter,efectividad};
            }).sort((a,b)=>b.efectividad-a.efectividad||b.inter-a.inter||b.vistas-a.vistas);
            tbody.innerHTML=ordenados.map(item=>{
                const a=item.aviso,estado=a.status||'pendiente';
                const textoEstado=estado==='activo'?'Activo':estado==='rechazado'?'Rechazado':'Pendiente';
                const url=typeof a.imagen_url==='string'?a.imagen_url.trim():'';
                const miniatura=/^https?:\/\//i.test(url)?`<img class="eu-miniatura" src="${escaparAtributo(url)}" alt="Imagen de ${escaparAtributo(a.titulo||'aviso')}" loading="lazy" decoding="async" onerror="this.style.display='none'">`:'<span class="eu-miniatura-vacia" aria-hidden="true">▧</span>';
                return `<tr><td><div class="eu-aviso-cell">${miniatura}<strong>${escapar(a.titulo||'Sin título')}</strong></div></td><td><span class="eu-estado ${escapar(estado)}">${textoEstado}</span></td><td class="eu-num"><strong>${item.efectividad.toFixed(1)}%</strong></td><td class="eu-num">${formatoNumero(item.vistas)}</td><td class="eu-num">${formatoNumero(item.likes)}</td><td class="eu-num">${formatoNumero(item.dislikes)}</td><td class="eu-num">${formatoNumero(item.comentariosAviso)}</td><td class="eu-num">${formatoNumero(item.inter)}</td></tr>`;
            }).join('');
        } catch(error){
            console.error('❌ Estadísticas personales:',error);
            ['eu-total-avisos','eu-activos','eu-vistas','eu-positivos','eu-negativos','eu-comentarios','eu-interacciones'].forEach(id=>{
                const el=document.getElementById(id);
                if(el)el.textContent='No disponible';
            });
            const tbody=document.getElementById('eu-tabla-cuerpo');
            if(tbody)tbody.innerHTML='<tr><td colspan="8" class="eu-vacio">No se pudieron cargar las estadísticas.</td></tr>';
        } finally {
            cargaEnCurso = false;
        }
    }
    function iniciar() {
        const usuario = obtenerUsuario();
        if (!document.body || !esUsuarioNormal(usuario)) return;
        instalarEstilos();
        document.addEventListener('elbarrio:admin-tab-change', event => {
            if (event.detail?.tab === 'mis-estadisticas') cargar();
        });
        document.addEventListener('elbarrio:admin-panels-ready', () => cargar());
        const intentar = () => {
            if (!document.getElementById('tab-mis-estadisticas')) return false;
            cargar();
            if (!window.__elBarrioPersonalMetricsTimer) {
                window.__elBarrioPersonalMetricsTimer = window.setInterval(() => {
                    if (document.visibilityState === 'visible') cargar();
                }, 45000);
                window.addEventListener('focus', cargar);
            }
            return true;
        };
        if (intentar()) return;
        const observador = new MutationObserver(() => {
            if (intentar()) observador.disconnect();
        });
        observador.observe(document.body, { childList: true, subtree: true });
        window.setTimeout(() => observador.disconnect(), 15000);
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar,{once:true});else iniciar();
})();
