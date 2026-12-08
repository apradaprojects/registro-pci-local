/* Registro PCI Local — aplicación (vanilla JS, sin dependencias). */
(function () {
  'use strict';

  const APP_VERSION = '1.1.0';
  const BACKUP_FORMAT = 'registro-pci-local-backup';
  const BACKUP_VERSION = 1;

  const TIPOS_NEGOCIO = ['Restaurante', 'Bar', 'Hotel', 'Comercio', 'Taller', 'Oficina', 'Nave industrial', 'Supermercado', 'Otros'];
  const TIPOS_EXT = ['Polvo ABC', 'CO₂', 'Agua', 'Espuma', 'Otros'];
  const CAPACIDADES = ['1 kg', '2 kg', '5 kg', '6 kg', '9 kg', '12 kg', 'Otros'];
  const TIPOS_EQUIPO = ['BIE 25 mm', 'BIE 45 mm', 'Rociadores automáticos', 'Extinción automática en cocina', 'Manta ignífuga',
    'Detección automática de incendios', 'Pulsadores y alarma', 'Hidrante', 'Columna seca', 'Alumbrado de emergencia', 'Señalización', 'Otros'];
  const LOCALIDADES_BASE = ['Vera', 'Garrucha', 'Mojácar', 'Cuevas del Almanzora', 'Turre', 'Los Gallardos', 'Antas', 'Bédar', 'Carboneras', 'Huércal-Overa', 'Pulpí', 'Zurgena', 'Sorbas', 'Palomares', 'Villaricos'];
  const EFICACIAS_BASE = ['8A 34B', '13A 89B C', '21A 113B C', '27A 183B C', '34A 233B C', '43A 233B C', '55A 233B C', '34B', '70B', '89B', '113B'];

  const view = document.getElementById('view');
  const titleEl = document.getElementById('title');
  const backBtn = document.getElementById('btn-back');

  const state = {
    dirty: false,
    currentHash: location.hash || '#/',
    urls: [],          // object URLs a liberar al cambiar de pantalla
    filtros: loadFiltros(),
  };

  /* ====================== Utilidades ====================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function fmtFecha(iso) {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }
  function nowISO() { return new Date().toISOString(); }
  function qty(x) {
    const n = parseInt(x && x.cantidad, 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }
  function clean(s) { return String(s == null ? '' : s).trim(); }
  function plural(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  /* Unidades detalladas por modelo. */
  function detalladas(exts) { return (exts || []).reduce((s, x) => s + qty(x), 0); }
  /* CANTIDAD anotada a mano para el establecimiento (null si no se anotó). */
  function cantidadAnotada(e) {
    const n = parseInt(e && e.cantidadExtintores, 10);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  /* Total de extintores del establecimiento: la CANTIDAD anotada o lo detallado, lo que sea mayor. */
  function totalExtEst(e, exts) { return Math.max(detalladas(exts), cantidadAnotada(e) || 0); }
  function equiposDe(e) { return Array.isArray(e && e.equipos) ? e.equipos.filter((q) => q && (q.tipo || q.observaciones)) : []; }
  function equiposTexto(e) { return equiposDe(e).map((q) => `${qty(q)}× ${q.tipo || 'Equipo'}${q.observaciones ? ` (${q.observaciones})` : ''}`).join('; '); }

  function toast(msg, ms = 2600) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, ms);
  }

  function revokeUrls() {
    state.urls.forEach((u) => URL.revokeObjectURL(u));
    state.urls = [];
  }
  function objUrl(blob) {
    const u = URL.createObjectURL(blob);
    state.urls.push(u);
    return u;
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 20000);
  }

  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  /* ---------- Diálogo de confirmación ---------- */
  function dialog({ title, html, buttons }) {
    return new Promise((resolve) => {
      const dlg = document.getElementById('dlg');
      $('#dlg-title').textContent = title;
      $('#dlg-body').innerHTML = html || '';
      const actions = $('#dlg-actions');
      actions.innerHTML = '';
      buttons.forEach((b) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'btn ' + (b.cls || 'btn-light');
        el.textContent = b.label;
        el.dataset.value = b.value;
        el.addEventListener('click', () => { dlg.close(); resolve(b.value); });
        actions.appendChild(el);
      });
      dlg.oncancel = () => resolve(null);
      dlg.showModal();
    });
  }
  async function confirmar(title, html, okLabel = 'Eliminar') {
    const r = await dialog({
      title, html,
      buttons: [{ label: okLabel, value: 'ok', cls: 'dlg-danger' }, { label: 'Cancelar', value: 'cancel', cls: 'btn-light' }],
    });
    return r === 'ok';
  }

  /* ====================== Datos ====================== */
  async function loadAll() {
    const [ests, exts] = await Promise.all([DB.getAll('establecimientos'), DB.getAll('extintores')]);
    const byEst = new Map();
    exts.forEach((x) => {
      if (!byEst.has(x.establecimientoId)) byEst.set(x.establecimientoId, []);
      byEst.get(x.establecimientoId).push(x);
    });
    return { ests, exts, byEst };
  }

  function sortEsts(ests) {
    return ests.slice().sort((a, b) =>
      (b.fechaVisita || '').localeCompare(a.fechaVisita || '') || (b.actualizado || '').localeCompare(a.actualizado || ''));
  }

  /* Valores distintos (sin duplicar por mayúsculas/acentos), ordenados. */
  /* Elige la forma de escribir más usada (y, a igualdad, la que lleva mayúscula). */
  function bestSpelling(variants) {
    let best = null, bn = -1;
    variants.forEach((n, v) => {
      if (n > bn || (n === bn && v !== v.toLowerCase() && best === best.toLowerCase())) { best = v; bn = n; }
    });
    return best;
  }
  function distinct(values) {
    const m = new Map();
    values.forEach((v) => {
      const c = clean(v);
      if (!c) return;
      const k = norm(c);
      if (!m.has(k)) m.set(k, new Map());
      m.get(k).set(c, (m.get(k).get(c) || 0) + 1);
    });
    return Array.from(m.values()).map(bestSpelling).sort((a, b) => a.localeCompare(b, 'es'));
  }

  function empresasDe(est, exts) {
    return distinct([est.empresa].concat((exts || []).map((x) => x.empresa)));
  }

  function totalEmpresas(data) {
    return distinct(data.ests.map((e) => e.empresa).concat(data.exts.map((x) => x.empresa))).length;
  }

  async function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const already = await navigator.storage.persisted();
        if (!already) await navigator.storage.persist();
      }
    } catch (e) { /* sin soporte */ }
  }

  /* ---------- Fotos: compresión en el móvil ---------- */
  async function compressImage(file, maxSide = 1600, quality = 0.78) {
    let src;
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      src = await new Promise((resolve, reject) => {
        const img = new Image();
        const u = URL.createObjectURL(file);
        img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('No se pudo leer la imagen')); };
        img.src = u;
      });
    }
    const w0 = src.width, h0 = src.height;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('No se pudo comprimir la imagen');
    return blob;
  }

  async function filesToBlobs(fileList) {
    const out = [];
    for (const f of Array.from(fileList || [])) {
      if (!f.type || !f.type.startsWith('image/')) continue;
      try { out.push(await compressImage(f)); } catch (e) { toast('No se pudo procesar una imagen: ' + e.message); }
    }
    return out;
  }

  function fotoRecord(blob, ownerTipo, ownerId, establecimientoId) {
    return { id: uid(), ownerTipo, ownerId, establecimientoId, tipoMime: blob.type || 'image/jpeg', blob, creado: nowISO() };
  }

  /* ---------- Visor de fotos ---------- */
  function openViewer(url, onDelete) {
    const v = document.getElementById('viewer');
    $('#viewer-img').src = url;
    v.hidden = false;
    const del = $('#viewer-del');
    del.hidden = !onDelete;
    del.onclick = async () => {
      if (await confirmar('Eliminar fotografía', '<p>¿Seguro que quieres eliminar esta fotografía?</p>')) {
        v.hidden = true;
        await onDelete();
      }
    };
    $('#viewer-close').onclick = () => { v.hidden = true; };
  }

  /* Campo de fotos dentro de un formulario: las altas/bajas se aplican al Guardar. */
  function photoField(container, existing) {
    const pending = [];         // blobs nuevos
    const toDelete = new Set(); // ids de fotos existentes a borrar
    const camId = uid(), galId = uid();
    container.innerHTML = `
      <div class="photos"></div>
      <div class="photo-btns">
        <label class="btn btn-light" for="${camId}">📷 Cámara</label>
        <label class="btn btn-light" for="${galId}">🖼 Galería</label>
      </div>
      <input class="hidden-input" id="${camId}" type="file" accept="image/*" capture="environment" data-photo="camara">
      <input class="hidden-input" id="${galId}" type="file" accept="image/*" multiple data-photo="galeria">`;
    const grid = $('.photos', container);

    function render() {
      grid.innerHTML = '';
      existing.filter((f) => !toDelete.has(f.id)).forEach((f) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'thumb';
        const url = objUrl(f.blob);
        b.innerHTML = `<img src="${url}" alt="Foto">`;
        b.onclick = () => openViewer(url, async () => { toDelete.add(f.id); state.dirty = true; render(); });
        grid.appendChild(b);
      });
      pending.forEach((blob, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'thumb';
        const url = objUrl(blob);
        b.innerHTML = `<img src="${url}" alt="Foto nueva"><span class="badge badge-red new-dot">nueva</span>`;
        b.onclick = () => openViewer(url, async () => { pending.splice(i, 1); render(); });
        grid.appendChild(b);
      });
    }
    $$('input[type=file]', container).forEach((inp) => {
      inp.addEventListener('change', async () => {
        const blobs = await filesToBlobs(inp.files);
        inp.value = '';
        blobs.forEach((b) => pending.push(b));
        if (blobs.length) state.dirty = true;
        render();
      });
    });
    render();
    return {
      ops(ownerTipo, ownerId, establecimientoId) {
        return {
          add: pending.map((b) => fotoRecord(b, ownerTipo, ownerId, establecimientoId)),
          del: Array.from(toDelete),
        };
      },
    };
  }

  /* Galería en pantallas de detalle: guarda o borra al momento. */
  function photoGallery(container, fotos, { ownerTipo, ownerId, establecimientoId, onChange, compact }) {
    const camId = uid(), galId = uid();
    container.innerHTML = `
      <div class="photos"></div>
      ${compact ? '' : `<div class="photo-btns">
        <label class="btn btn-light" for="${camId}">📷 Cámara</label>
        <label class="btn btn-light" for="${galId}">🖼 Galería</label>
      </div>
      <input class="hidden-input" id="${camId}" type="file" accept="image/*" capture="environment" data-photo="camara">
      <input class="hidden-input" id="${galId}" type="file" accept="image/*" multiple data-photo="galeria">`}`;
    const grid = $('.photos', container);
    fotos.forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'thumb';
      const url = objUrl(f.blob);
      b.innerHTML = `<img src="${url}" alt="Foto">`;
      b.onclick = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        openViewer(url, async () => { await DB.del('fotos', f.id); toast('Fotografía eliminada'); onChange(); });
      };
      grid.appendChild(b);
    });
    $$('input[type=file]', container).forEach((inp) => {
      inp.addEventListener('change', async () => {
        const blobs = await filesToBlobs(inp.files);
        inp.value = '';
        if (!blobs.length) return;
        await DB.batch((s) => blobs.forEach((b) => s.fotos.put(fotoRecord(b, ownerTipo, ownerId, establecimientoId))));
        await touchEst(establecimientoId);
        requestPersist();
        toast(blobs.length === 1 ? 'Fotografía guardada' : `${blobs.length} fotografías guardadas`);
        onChange();
      });
    });
  }

  async function touchEst(id) {
    const e = await DB.get('establecimientos', id);
    if (e) { e.actualizado = nowISO(); await DB.put('establecimientos', e); }
  }

  /* ---------- Controles de formulario ---------- */
  function selectOther(name, label, options, value) {
    const v = clean(value);
    const inList = !v || options.includes(v);
    const sel = inList ? v : 'Otros';
    return `<div class="field">
      <label for="f-${name}">${esc(label)}</label>
      <select id="f-${name}" data-other="${name}">
        <option value="">—</option>
        ${options.map((o) => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>
      <input type="text" id="f-${name}-otro" class="other-input" placeholder="Especificar (opcional)" value="${inList ? '' : esc(v)}" ${sel === 'Otros' ? '' : 'hidden'}>
    </div>`;
  }
  function readSelectOther(form, name) {
    const s = $(`#f-${name}`, form).value;
    if (s === 'Otros') return clean($(`#f-${name}-otro`, form).value) || 'Otros';
    return s;
  }
  function wireSelectOther(form) {
    $$('select[data-other]', form).forEach((s) => {
      const other = $(`#f-${s.dataset.other}-otro`, form);
      s.addEventListener('change', () => {
        other.hidden = s.value !== 'Otros';
        if (!other.hidden) other.focus();
      });
    });
  }
  function textField(name, label, value, { list, placeholder, inputmode } = {}) {
    return `<div class="field">
      <label for="f-${name}">${esc(label)}</label>
      <input type="text" id="f-${name}" value="${esc(value)}" autocomplete="off" ${list ? `list="dl-${name}"` : ''} ${placeholder ? `placeholder="${esc(placeholder)}"` : ''} ${inputmode ? `inputmode="${inputmode}"` : ''}>
      ${list ? `<datalist id="dl-${name}">${list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}
    </div>`;
  }
  function areaField(name, label, value) {
    return `<div class="field"><label for="f-${name}">${esc(label)}</label><textarea id="f-${name}">${esc(value)}</textarea></div>`;
  }

  function setHeader(title, back) {
    titleEl.textContent = title;
    document.title = title === 'Registro PCI Local' ? title : `${title} · Registro PCI Local`;
    backBtn.hidden = !back;
    backBtn.onclick = back ? () => { if (typeof back === 'string') location.hash = back; else history.back(); } : null;
  }
  function setNav(key) {
    $$('.bottomnav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  }

  /* ====================== Pantallas ====================== */

  /* ---------- Inicio ---------- */
  async function vHome() {
    setHeader('Registro PCI Local'); setNav('inicio');
    const data = await loadAll();
    const totalExt = data.ests.reduce((s, e) => s + totalExtEst(e, data.byEst.get(e.id)), 0);
    const ultimos = sortEsts(data.ests).slice(0, 5);
    const last = localStorage.getItem('ultimaCopia');
    let aviso = '';
    if (data.ests.length) {
      const dias = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
      if (dias === null) aviso = 'Aún no has hecho ninguna copia de seguridad.';
      else if (dias >= 7) aviso = `Tu última copia de seguridad es de hace ${dias} días.`;
    }
    view.innerHTML = `
      ${aviso ? `<div class="notice">${aviso} <a href="#/copias">Hacer copia ahora</a></div>` : ''}
      <div class="kpis">
        <div class="kpi"><b id="kpi-est">${data.ests.length}</b><span>Establecimientos</span></div>
        <div class="kpi"><b id="kpi-ext">${totalExt}</b><span>Extintores</span></div>
        <div class="kpi"><b id="kpi-emp">${totalEmpresas(data)}</b><span>Empresas</span></div>
      </div>
      <a class="btn btn-primary btn-big" href="#/nuevo" id="btn-nuevo">＋ NUEVO ESTABLECIMIENTO</a>
      <a class="btn btn-dark" href="#/datos" id="btn-ver">VER BASE DE DATOS</a>
      <div class="section-title">Últimos visitados</div>
      ${ultimos.length ? `<ul class="list">${ultimos.map((e) => estItem(e, data.byEst.get(e.id) || [])).join('')}</ul>`
        : '<div class="empty">Todavía no hay establecimientos.<br>Pulsa «Nuevo establecimiento» para empezar.</div>'}
    `;
  }

  function estItem(e, exts, matchHtml) {
    const n = totalExtEst(e, exts);
    const eqTxt = equiposDe(e).map((q) => `${qty(q)}× ${q.tipo || 'Equipo'}`).join(', ');
    const sub = [e.tipo, e.localidad, fmtFecha(e.fechaVisita)].filter(Boolean).map(esc).join(' · ');
    const emp = empresasDe(e, exts).join(', ');
    return `<li><a class="item" href="#/est/${e.id}" data-est="${esc(e.id)}">
      <div class="item-row">
        <div>
          <div class="item-title">${esc(e.nombre || 'Sin nombre')}</div>
          <div class="item-sub">${sub || 'Sin datos'}</div>
          ${emp ? `<div class="item-sub">Empresa: ${esc(emp)}</div>` : ''}
          ${eqTxt ? `<div class="item-sub">Equipo adicional: ${esc(eqTxt)}</div>` : ''}
        </div>
        ${n ? `<span class="badge">${plural(n, 'extintor', 'extintores')}</span>` : '<span class="badge badge-warn">Sin extintores</span>'}
      </div>
      ${matchHtml || ''}
    </a></li>`;
  }

  /* ---------- Formulario de establecimiento ---------- */
  async function vEstForm(id, focoEquipo) {
    setNav(id ? 'datos' : 'inicio');
    const data = await loadAll();
    let e = id ? await DB.get('establecimientos', id) : null;
    if (id && !e) return notFound();
    const fotos = id ? (await DB.byIndex('fotos', 'ownerId', id)) : [];
    const isNew = !e;
    if (isNew) {
      e = { id: uid(), fechaVisita: today(), localidad: localStorage.getItem('ultimaLocalidad') || '' };
    }
    setHeader(isNew ? 'Nuevo establecimiento' : 'Editar establecimiento', isNew ? '#/' : `#/est/${e.id}`);
    const localidades = distinct(LOCALIDADES_BASE.concat(data.ests.map((x) => x.localidad)));
    const empresas = distinct(data.ests.map((x) => x.empresa).concat(data.exts.map((x) => x.empresa)));

    view.innerHTML = `
      <form id="form-est" autocomplete="off" novalidate>
        <div class="card">
          ${textField('nombre', 'Nombre del establecimiento', e.nombre)}
          ${selectOther('tipo', 'Tipo de negocio', TIPOS_NEGOCIO, e.tipo)}
          <div class="field field-qty">
            <label for="f-cantidadExtintores">CANTIDAD de extintores</label>
            <div class="stepper">
              <button type="button" id="cant-minus" aria-label="Restar">−</button>
              <input type="number" id="f-cantidadExtintores" min="0" step="1" inputmode="numeric" placeholder="—" value="${cantidadAnotada(e) == null ? '' : cantidadAnotada(e)}">
              <button type="button" id="cant-plus" aria-label="Sumar">＋</button>
            </div>
            <div class="hint">Total que hay en el local. Los modelos se detallan después en «Añadir extintor».</div>
          </div>
          ${textField('direccion', 'Dirección o ubicación', e.direccion)}
          ${textField('localidad', 'Localidad', e.localidad, { list: localidades })}
          <div class="field">
            <span class="label">Coordenadas GPS</span>
            <div class="gps-box">
              <button type="button" class="btn btn-light btn-small" id="btn-gps">📍 Obtener ubicación</button>
              <span class="gps-info" id="gps-info"></span>
            </div>
            <input type="hidden" id="f-lat" value="${e.lat == null ? '' : e.lat}">
            <input type="hidden" id="f-lng" value="${e.lng == null ? '' : e.lng}">
            <input type="hidden" id="f-gpsPrecision" value="${e.gpsPrecision == null ? '' : e.gpsPrecision}">
          </div>
          <div class="field"><label for="f-fechaVisita">Fecha de visita</label><input type="date" id="f-fechaVisita" value="${esc(e.fechaVisita || '')}"></div>
          ${textField('empresa', 'Empresa suministradora o mantenedora', e.empresa, { list: empresas })}
          ${areaField('observaciones', 'Observaciones generales', e.observaciones)}
        </div>
        <div class="card" id="card-equipos"><h2>Equipo adicional</h2>
          <p class="hint" style="margin-top:0">Otros sistemas de protección contra incendios: BIE, rociadores, extinción en cocina, mantas…</p>
          <div id="equipos"></div>
          <button type="button" class="btn btn-light" id="btn-add-equipo">＋ Añadir equipo adicional</button>
        </div>
        <div class="card"><h2>Fotografías del establecimiento</h2><div id="photo-field"></div></div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary" id="btn-guardar">Guardar</button>
        </div>
      </form>`;

    const form = $('#form-est');
    wireSelectOther(form);
    const pf = photoField($('#photo-field'), fotos);
    form.addEventListener('input', () => { state.dirty = true; });

    const cantIn = $('#f-cantidadExtintores');
    $('#cant-minus').onclick = () => { const v = parseInt(cantIn.value, 10); cantIn.value = Number.isFinite(v) && v > 0 ? v - 1 : ''; state.dirty = true; };
    $('#cant-plus').onclick = () => { const v = parseInt(cantIn.value, 10); cantIn.value = Number.isFinite(v) ? v + 1 : 1; state.dirty = true; };

    const eqBox = $('#equipos');
    function equipoRow(q) {
      const div = document.createElement('div');
      div.className = 'equipo-row';
      div.dataset.id = q.id || uid();
      const v = clean(q.tipo);
      const inList = !v || TIPOS_EQUIPO.includes(v);
      const sel = inList ? v : 'Otros';
      div.innerHTML = `
        <div class="field">
          <label>Tipo de equipo</label>
          <select class="eq-tipo"><option value="">—</option>${TIPOS_EQUIPO.map((o) => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
          <input type="text" class="eq-otro other-input" placeholder="Especificar (opcional)" value="${inList ? '' : esc(v)}" ${sel === 'Otros' ? '' : 'hidden'}>
        </div>
        <div class="field">
          <label>Cantidad</label>
          <div class="stepper">
            <button type="button" class="eq-minus" aria-label="Restar">−</button>
            <input type="number" class="eq-cant" min="1" step="1" inputmode="numeric" value="${qty(q)}">
            <button type="button" class="eq-plus" aria-label="Sumar">＋</button>
          </div>
        </div>
        <div class="field"><label>Observaciones</label><input type="text" class="eq-obs" value="${esc(q.observaciones)}" autocomplete="off"></div>
        <button type="button" class="linkbtn eq-del">Quitar este equipo</button>`;
      const s = $('.eq-tipo', div), o = $('.eq-otro', div), c = $('.eq-cant', div);
      s.onchange = () => { o.hidden = s.value !== 'Otros'; if (!o.hidden) o.focus(); };
      $('.eq-minus', div).onclick = () => { c.value = Math.max(1, (parseInt(c.value, 10) || 1) - 1); state.dirty = true; };
      $('.eq-plus', div).onclick = () => { c.value = (parseInt(c.value, 10) || 0) + 1; state.dirty = true; };
      $('.eq-del', div).onclick = async () => {
        const filled = s.value || clean($('.eq-obs', div).value);
        if (filled && !(await confirmar('Quitar equipo adicional', '<p>¿Quitar este equipo del establecimiento? Se aplicará al pulsar Guardar.</p>', 'Quitar'))) return;
        div.remove(); state.dirty = true;
      };
      eqBox.appendChild(div);
      return div;
    }
    equiposDe(e).forEach(equipoRow);
    $('#btn-add-equipo').onclick = () => { const d = equipoRow({}); state.dirty = true; $('.eq-tipo', d).focus(); };
    if (focoEquipo) {
      const d = equipoRow({});
      setTimeout(() => { $('#card-equipos').scrollIntoView({ block: 'start' }); $('.eq-tipo', d).focus(); }, 50);
    }

    const gpsInfo = $('#gps-info');
    function showGps() {
      const lat = $('#f-lat').value, lng = $('#f-lng').value, p = $('#f-gpsPrecision').value;
      gpsInfo.innerHTML = lat && lng
        ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}${p ? ` (±${Math.round(p)} m)` : ''} · <button type="button" class="linkbtn" id="gps-clear">Quitar</button>`
        : 'Sin coordenadas';
      const c = $('#gps-clear');
      if (c) c.onclick = () => { $('#f-lat').value = ''; $('#f-lng').value = ''; $('#f-gpsPrecision').value = ''; state.dirty = true; showGps(); };
    }
    showGps();
    $('#btn-gps').onclick = () => {
      if (!navigator.geolocation) { toast('Este dispositivo no permite obtener la ubicación'); return; }
      gpsInfo.textContent = 'Buscando ubicación…';
      navigator.geolocation.getCurrentPosition((pos) => {
        $('#f-lat').value = pos.coords.latitude;
        $('#f-lng').value = pos.coords.longitude;
        $('#f-gpsPrecision').value = pos.coords.accuracy;
        state.dirty = true;
        showGps();
      }, (err) => {
        const msg = err.code === 1 ? 'Permiso de ubicación denegado' : 'No se pudo obtener la ubicación';
        gpsInfo.textContent = msg;
        toast(msg);
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    };

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const num = (v) => (v === '' || v == null ? null : Number(v));
      const rec = Object.assign({}, e, {
        nombre: clean($('#f-nombre').value),
        tipo: readSelectOther(form, 'tipo'),
        direccion: clean($('#f-direccion').value),
        localidad: clean($('#f-localidad').value),
        lat: num($('#f-lat').value),
        lng: num($('#f-lng').value),
        gpsPrecision: num($('#f-gpsPrecision').value),
        fechaVisita: $('#f-fechaVisita').value,
        empresa: clean($('#f-empresa').value),
        observaciones: clean($('#f-observaciones').value),
        cantidadExtintores: (() => { const v = parseInt(cantIn.value, 10); return Number.isFinite(v) && v >= 0 ? v : null; })(),
        equipos: $$('.equipo-row', eqBox).map((d) => {
          const t = $('.eq-tipo', d).value;
          const n = parseInt($('.eq-cant', d).value, 10);
          return {
            id: d.dataset.id,
            tipo: t === 'Otros' ? (clean($('.eq-otro', d).value) || 'Otros') : t,
            cantidad: Number.isFinite(n) && n > 0 ? n : 1,
            observaciones: clean($('.eq-obs', d).value),
          };
        }).filter((q) => q.tipo || q.observaciones),
        actualizado: nowISO(),
      });
      if (!rec.creado) rec.creado = rec.actualizado;
      const ops = pf.ops('establecimiento', rec.id, rec.id);
      await DB.batch((s) => {
        s.establecimientos.put(rec);
        ops.add.forEach((f) => s.fotos.put(f));
        ops.del.forEach((fid) => s.fotos.delete(fid));
      });
      if (rec.localidad) localStorage.setItem('ultimaLocalidad', rec.localidad);
      requestPersist();
      state.dirty = false;
      toast(isNew ? 'Establecimiento guardado' : 'Cambios guardados');
      if (isNew) location.replace(`#/est/${rec.id}`); else location.hash = `#/est/${rec.id}`;
    });
  }

  /* ---------- Detalle de establecimiento ---------- */
  async function vEstDetail(id) {
    setNav('datos');
    const e = await DB.get('establecimientos', id);
    if (!e) return notFound();
    setHeader(e.nombre || 'Establecimiento', '#/datos');
    const exts = (await DB.byIndex('extintores', 'establecimientoId', id))
      .sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
    const fotosAll = await DB.byIndex('fotos', 'establecimientoId', id);
    const fotosEst = fotosAll.filter((f) => f.ownerId === id);
    const total = totalExtEst(e, exts);
    const det = detalladas(exts);
    const anot = cantidadAnotada(e);
    const eqs = equiposDe(e);
    const mapa = e.lat != null && e.lng != null
      ? `<a href="https://www.google.com/maps?q=${e.lat},${e.lng}" target="_blank" rel="noopener noreferrer">${Number(e.lat).toFixed(5)}, ${Number(e.lng).toFixed(5)}</a>` : '';
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');

    view.innerHTML = `
      <div class="card">
        <div class="item-row">
          <div>
            <div class="item-title" id="det-nombre">${esc(e.nombre || 'Sin nombre')}</div>
            <div class="item-sub">${[e.tipo, e.localidad].filter(Boolean).map(esc).join(' · ') || '—'}</div>
          </div>
          <a class="btn btn-light btn-small" href="#/est/${e.id}/editar" id="btn-editar">Editar</a>
        </div>
        <dl class="kv" style="margin-top:12px">
          ${row('Fecha visita', esc(fmtFecha(e.fechaVisita)))}
          ${row('Dirección', esc(e.direccion))}
          ${row('GPS', mapa)}
          ${row('Empresa', esc(e.empresa))}
          ${row('Cantidad', anot == null ? '' : `<b id="det-cantidad">${anot}</b> extintores`)}
          ${row('Observaciones', esc(e.observaciones).replace(/\n/g, '<br>'))}
        </dl>
      </div>

      <div class="section-title"><span id="det-total">Extintores (${total})</span></div>
      ${anot != null && det < anot ? `<p class="hint" id="det-pendientes" style="margin-top:-4px">${det} de ${anot} detallados por modelo.</p>` : ''}
      <a class="btn btn-primary" href="#/est/${e.id}/extintor" id="btn-add-ext">＋ Añadir extintor</a>
      <div id="ext-list" style="margin-top:12px"></div>

      <div class="section-title"><span>Equipo adicional (${eqs.length})</span></div>
      <div class="card" id="det-equipos">
        ${eqs.length ? `<ul class="list eq-list">${eqs.map((q) => `<li><b>${qty(q)}×</b> ${esc(q.tipo || 'Equipo')}${q.observaciones ? ` <span class="muted">· ${esc(q.observaciones)}</span>` : ''}</li>`).join('')}</ul>` : '<div class="muted">Sin equipo adicional registrado.</div>'}
        <a class="btn btn-light" href="#/est/${e.id}/editar/equipo" id="btn-add-eq" style="margin-top:10px">＋ Añadir equipo adicional</a>
      </div>

      <div class="section-title"><span>Fotografías del establecimiento</span></div>
      <div class="card" id="est-photos"></div>

      <button type="button" class="btn btn-danger" id="btn-del-est" style="margin-top:22px">Eliminar establecimiento</button>
    `;

    const list = $('#ext-list');
    if (!exts.length) list.innerHTML = '<div class="empty">Sin extintores registrados todavía.</div>';
    exts.forEach((x) => {
      const fotos = fotosAll.filter((f) => f.ownerId === x.id);
      const div = document.createElement('a');
      div.className = 'item ext-card';
      div.href = `#/ext/${x.id}`;
      div.dataset.ext = x.id;
      const linea = [x.tipo, x.capacidad].filter(Boolean).join(' · ') || 'Extintor';
      const marca = [x.marca, x.modelo].filter(Boolean).join(' ');
      const det = [
        x.eficacia && `Eficacia: ${esc(x.eficacia)}`,
        x.fabricante && `Fabricante: ${esc(x.fabricante)}`,
        x.empresa && `Empresa: ${esc(x.empresa)}`,
        x.fechaFabricacion && `Fabricación: ${esc(x.fechaFabricacion)}`,
      ].filter(Boolean).join(' · ');
      div.innerHTML = `
        <div class="ext-head">
          <div>
            <div class="item-title">${esc(linea)}</div>
            <div class="item-sub">${esc(marca) || '<i>Marca/modelo sin indicar</i>'}</div>
            ${det ? `<div class="item-sub">${det}</div>` : ''}
            ${x.observaciones ? `<div class="item-sub">${esc(x.observaciones)}</div>` : ''}
          </div>
          <div class="ext-qty">×${qty(x)}</div>
        </div>
        <div class="ext-photos"></div>`;
      list.appendChild(div);
      if (fotos.length) {
        photoGallery($('.ext-photos', div), fotos, { ownerTipo: 'extintor', ownerId: x.id, establecimientoId: id, compact: true, onChange: () => vEstDetail(id) });
      }
    });

    photoGallery($('#est-photos'), fotosEst, { ownerTipo: 'establecimiento', ownerId: id, establecimientoId: id, onChange: () => vEstDetail(id) });

    $('#btn-del-est').onclick = async () => {
      const ok = await confirmar('Eliminar establecimiento',
        `<p>Se eliminará <b>${esc(e.nombre || 'este establecimiento')}</b> junto con ${plural(exts.length, 'registro de extintor', 'registros de extintores')} y ${plural(fotosAll.length, 'fotografía', 'fotografías')}.</p><p><b>Esta acción no se puede deshacer.</b></p>`);
      if (!ok) return;
      await DB.deleteEstablecimiento(id);
      toast('Establecimiento eliminado');
      location.replace('#/datos');
    };
  }

  /* ---------- Formulario de extintor ---------- */
  async function vExtForm(extId, estIdParam) {
    setNav('datos');
    const data = await loadAll();
    let x = extId ? await DB.get('extintores', extId) : null;
    if (extId && !x) return notFound();
    const estId = x ? x.establecimientoId : estIdParam;
    const est = await DB.get('establecimientos', estId);
    if (!est) return notFound();
    const isNew = !x;
    if (isNew) x = { id: uid(), establecimientoId: estId, cantidad: 1 };
    const fotos = isNew ? [] : await DB.byIndex('fotos', 'ownerId', x.id);
    setHeader(isNew ? 'Nuevo extintor' : 'Editar extintor', `#/est/${estId}`);

    const dl = (k) => distinct(data.exts.map((r) => r[k]));
    const empresas = distinct(data.ests.map((r) => r.empresa).concat(data.exts.map((r) => r.empresa)));

    view.innerHTML = `
      <div class="muted small" style="margin:0 2px 10px">Establecimiento: <b>${esc(est.nombre || 'Sin nombre')}</b></div>
      <form id="form-ext" autocomplete="off" novalidate>
        <div class="card">
          <div class="grid2">
            ${selectOther('tipo', 'Tipo', TIPOS_EXT, x.tipo)}
            ${selectOther('capacidad', 'Capacidad', CAPACIDADES, x.capacidad)}
          </div>
          <div class="grid2">
            ${textField('marca', 'Marca', x.marca, { list: dl('marca') })}
            ${textField('modelo', 'Modelo', x.modelo, { list: dl('modelo') })}
          </div>
          ${textField('eficacia', 'Eficacia', x.eficacia, { list: distinct(EFICACIAS_BASE.concat(dl('eficacia'))), placeholder: 'Ej.: 27A 183B C' })}
          <div class="field">
            <label for="f-cantidad">Cantidad de unidades</label>
            <div class="stepper">
              <button type="button" id="qty-minus" aria-label="Restar">−</button>
              <input type="number" id="f-cantidad" min="1" step="1" inputmode="numeric" value="${esc(qty(x))}">
              <button type="button" id="qty-plus" aria-label="Sumar">＋</button>
            </div>
          </div>
          ${textField('fabricante', 'Fabricante', x.fabricante, { list: dl('fabricante') })}
          ${textField('empresa', 'Empresa suministradora o mantenedora', x.empresa, { list: empresas, placeholder: est.empresa ? `Si es distinta de ${est.empresa}` : 'Si se conoce' })}
          ${textField('fechaFabricacion', 'Fecha de fabricación', x.fechaFabricacion, { placeholder: 'Ej.: 2021 o 03/2021' })}
          ${areaField('observaciones', 'Observaciones', x.observaciones)}
        </div>
        <div class="card"><h2>Fotografías del extintor</h2><div id="photo-field"></div></div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary" id="btn-guardar" data-next="detalle">Guardar</button>
          <button type="submit" class="btn btn-light" id="btn-guardar-otro" data-next="otro">Guardar y añadir otro</button>
        </div>
        ${isNew ? '' : '<button type="button" class="btn btn-danger" id="btn-del-ext" style="margin-top:14px">Eliminar extintor</button>'}
      </form>`;

    const form = $('#form-ext');
    wireSelectOther(form);
    const pf = photoField($('#photo-field'), fotos);
    form.addEventListener('input', () => { state.dirty = true; });
    const qIn = $('#f-cantidad');
    $('#qty-minus').onclick = () => { qIn.value = Math.max(1, (parseInt(qIn.value, 10) || 1) - 1); state.dirty = true; };
    $('#qty-plus').onclick = () => { qIn.value = (parseInt(qIn.value, 10) || 0) + 1; state.dirty = true; };

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const next = (ev.submitter && ev.submitter.dataset.next) || 'detalle';
      const n = parseInt(qIn.value, 10);
      const rec = Object.assign({}, x, {
        tipo: readSelectOther(form, 'tipo'),
        capacidad: readSelectOther(form, 'capacidad'),
        marca: clean($('#f-marca').value),
        modelo: clean($('#f-modelo').value),
        eficacia: clean($('#f-eficacia').value),
        cantidad: Number.isFinite(n) && n > 0 ? n : 1,
        fabricante: clean($('#f-fabricante').value),
        empresa: clean($('#f-empresa').value),
        fechaFabricacion: clean($('#f-fechaFabricacion').value),
        observaciones: clean($('#f-observaciones').value),
        actualizado: nowISO(),
      });
      if (!rec.creado) rec.creado = rec.actualizado;
      const ops = pf.ops('extintor', rec.id, estId);
      const estRec = Object.assign({}, est, { actualizado: rec.actualizado });
      await DB.batch((s) => {
        s.extintores.put(rec);
        s.establecimientos.put(estRec);
        ops.add.forEach((f) => s.fotos.put(f));
        ops.del.forEach((fid) => s.fotos.delete(fid));
      });
      requestPersist();
      state.dirty = false;
      toast(isNew ? 'Extintor guardado' : 'Cambios guardados');
      if (next === 'otro') {
        if (location.hash === `#/est/${estId}/extintor`) render(); else location.replace(`#/est/${estId}/extintor`);
      } else {
        location.replace(`#/est/${estId}`);
      }
    });

    const delBtn = $('#btn-del-ext');
    if (delBtn) delBtn.onclick = async () => {
      const ok = await confirmar('Eliminar extintor',
        `<p>Se eliminará el registro <b>${esc([x.tipo, x.capacidad, x.marca, x.modelo].filter(Boolean).join(' ') || 'de este extintor')}</b> (${plural(qty(x), 'unidad', 'unidades')}) y ${plural(fotos.length, 'fotografía', 'fotografías')}.</p><p><b>Esta acción no se puede deshacer.</b></p>`);
      if (!ok) return;
      await DB.deleteExtintor(x.id);
      await touchEst(estId);
      state.dirty = false;
      toast('Extintor eliminado');
      location.replace(`#/est/${estId}`);
    };
  }

  /* ---------- Base de datos: búsqueda y filtros ---------- */
  function loadFiltros() {
    try { return JSON.parse(sessionStorage.getItem('filtros')) || {}; } catch (e) { return {}; }
  }
  function saveFiltros() { sessionStorage.setItem('filtros', JSON.stringify(state.filtros)); }

  const FILTROS = [
    { k: 'localidad', label: 'Localidad', nivel: 'est' },
    { k: 'empresa', label: 'Empresa suministradora', nivel: 'empresa' },
    { k: 'marca', label: 'Marca', nivel: 'ext' },
    { k: 'modelo', label: 'Modelo', nivel: 'ext' },
    { k: 'tipo', label: 'Tipo de extintor', nivel: 'ext' },
    { k: 'capacidad', label: 'Capacidad', nivel: 'ext' },
    { k: 'equipo', label: 'Equipo adicional', nivel: 'equipo' },
  ];

  function filtrar(data, f) {
    const q = norm(f.q);
    const extFilters = FILTROS.filter((d) => d.nivel === 'ext' && f[d.k]);
    const out = [];
    sortEsts(data.ests).forEach((e) => {
      const exts = data.byEst.get(e.id) || [];
      if (f.localidad && norm(e.localidad) !== norm(f.localidad)) return;
      if (f.empresa && !empresasDe(e, exts).some((x) => norm(x) === norm(f.empresa))) return;
      if (f.equipo && !equiposDe(e).some((q) => norm(q.tipo) === norm(f.equipo))) return;
      let matching = exts;
      if (extFilters.length) {
        matching = exts.filter((x) => extFilters.every((d) => norm(x[d.k]) === norm(f[d.k])));
        if (!matching.length) return;
      }
      if (q) {
        const hay = [e.nombre, e.direccion, e.localidad, e.empresa, e.tipo, e.observaciones]
          .concat(...exts.map((x) => [x.marca, x.modelo, x.fabricante, x.empresa, x.eficacia]))
          .concat(...equiposDe(e).map((q) => [q.tipo, q.observaciones]))
          .map(norm).join(' | ');
        if (!q.split(' ').every((w) => hay.includes(w))) return;
      }
      out.push({ e, exts, matching, filteredExt: extFilters.length > 0 });
    });
    return out;
  }

  async function vDatos() {
    setHeader('Base de datos'); setNav('datos');
    const data = await loadAll();
    const f = state.filtros;
    const opts = {
      localidad: distinct(data.ests.map((e) => e.localidad)),
      empresa: distinct(data.ests.map((e) => e.empresa).concat(data.exts.map((x) => x.empresa))),
      marca: distinct(data.exts.map((x) => x.marca)),
      modelo: distinct(data.exts.map((x) => x.modelo)),
      tipo: distinct(data.exts.map((x) => x.tipo)),
      capacidad: distinct(data.exts.map((x) => x.capacidad)),
      equipo: distinct([].concat(...data.ests.map((e) => equiposDe(e).map((q) => q.tipo)))),
    };
    const activos = FILTROS.filter((d) => f[d.k]).length;
    view.innerHTML = `
      <div class="searchbar">
        <input type="search" id="q" placeholder="Buscar por nombre, localidad, marca…" value="${esc(f.q || '')}" autocomplete="off">
      </div>
      <details class="filters" id="filters" ${activos ? 'open' : ''}>
        <summary><span>Filtros${activos ? ` (${activos})` : ''}</span><span>▾</span></summary>
        <div class="filters-body">
          ${FILTROS.map((d) => `<div class="field">
            <label for="flt-${d.k}">${d.label}</label>
            <select id="flt-${d.k}" data-k="${d.k}">
              <option value="">Todos</option>
              ${opts[d.k].map((o) => `<option ${norm(o) === norm(f[d.k]) ? 'selected' : ''}>${esc(o)}</option>`).join('')}
            </select></div>`).join('')}
          <button type="button" class="btn btn-light" id="btn-clear">Limpiar filtros</button>
        </div>
      </details>
      <div class="result-count" id="result-count"></div>
      <ul class="list" id="results"></ul>`;

    function draw() {
      const res = filtrar(data, f);
      const nExt = res.reduce((s, r) => s + (r.filteredExt ? detalladas(r.matching) : totalExtEst(r.e, r.exts)), 0);
      $('#result-count').textContent = `${plural(res.length, 'establecimiento', 'establecimientos')} · ${plural(nExt, 'extintor', 'extintores')}`;
      $('#results').innerHTML = res.length
        ? res.map((r) => estItem(r.e, r.exts, r.filteredExt
          ? `<div class="match">Coinciden: ${r.matching.map((x) => esc(`${qty(x)}× ${[x.tipo, x.capacidad, x.marca, x.modelo].filter(Boolean).join(' ')}`)).join('; ')}</div>` : '')).join('')
        : `<div class="empty">${data.ests.length ? 'Ningún establecimiento coincide con la búsqueda.' : 'Todavía no hay establecimientos.'}</div>`;
    }
    $('#q').addEventListener('input', (ev) => { f.q = ev.target.value; saveFiltros(); draw(); });
    $$('select[data-k]').forEach((s) => s.addEventListener('change', () => {
      f[s.dataset.k] = s.value; saveFiltros(); draw();
      const n = FILTROS.filter((d) => f[d.k]).length;
      $('#filters summary span').textContent = 'Filtros' + (n ? ` (${n})` : '');
    }));
    $('#btn-clear').onclick = () => { state.filtros = {}; saveFiltros(); vDatos(); };
    draw();
  }

  /* ---------- Estadísticas ---------- */
  function contar(items, keyFn, weightFn) {
    const m = new Map();
    items.forEach((it) => {
      const label = clean(keyFn(it));
      if (!label) return;
      const k = norm(label);
      if (!m.has(k)) m.set(k, { variants: new Map(), n: 0 });
      const r = m.get(k), w = weightFn ? weightFn(it) : 1;
      r.n += w;
      r.variants.set(label, (r.variants.get(label) || 0) + 1);
    });
    return Array.from(m.values()).map((r) => ({ label: bestSpelling(r.variants), n: r.n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'es'));
  }
  function bars(title, rows, unidad, id) {
    const max = rows.length ? rows[0].n : 0;
    return `<div class="card" id="${id}"><h2>${esc(title)}</h2>
      ${rows.length ? `<ul class="bars">${rows.slice(0, 15).map((r) => `
        <li><div class="bar-label"><span>${esc(r.label)}</span><b>${r.n}</b></div>
        <div class="bar"><i style="width:${max ? Math.max(3, Math.round(r.n / max * 100)) : 0}%"></i></div></li>`).join('')}</ul>
        ${rows.length > 15 ? `<div class="muted small">y ${rows.length - 15} más…</div>` : ''}
        <div class="muted small" style="margin-top:6px">${unidad}</div>`
        : '<div class="muted">Sin datos todavía.</div>'}</div>`;
  }

  async function vStats() {
    setHeader('Estadísticas'); setNav('estadisticas');
    const data = await loadAll();
    const totalExt = data.ests.reduce((s, e) => s + totalExtEst(e, data.byEst.get(e.id)), 0);
    const w = qty;

    // Empresas: establecimientos donde aparece y extintores que mantiene
    const canon = (vals) => new Map(distinct(vals).map((v) => [norm(v), v]));
    const empCanon = canon(data.ests.map((e) => e.empresa).concat(data.exts.map((x) => x.empresa)));
    const locCanon = canon(data.ests.map((e) => e.localidad));
    const emp = new Map();
    const addEmp = (name, field, val) => {
      const c = clean(name); if (!c) return;
      const k = norm(c);
      if (!emp.has(k)) emp.set(k, { label: empCanon.get(k) || c, est: new Set(), ext: 0 });
      if (field === 'est') emp.get(k).est.add(val); else emp.get(k).ext += val;
    };
    data.ests.forEach((e) => {
      const exts = data.byEst.get(e.id) || [];
      empresasDe(e, exts).forEach((n) => addEmp(n, 'est', e.id));
      exts.forEach((x) => addEmp(x.empresa || e.empresa, 'ext', qty(x)));
      const sinDetallar = totalExtEst(e, exts) - detalladas(exts);
      if (sinDetallar > 0) addEmp(e.empresa, 'ext', sinDetallar);
    });
    const empRows = Array.from(emp.values()).sort((a, b) => b.est.size - a.est.size || b.ext - a.ext || a.label.localeCompare(b.label, 'es'));

    // Localidades
    const loc = new Map();
    data.ests.forEach((e) => {
      const c = clean(e.localidad) || 'Sin localidad';
      const k = norm(c);
      if (!loc.has(k)) loc.set(k, { label: locCanon.get(k) || c, est: 0, ext: 0 });
      const r = loc.get(k);
      r.est += 1;
      r.ext += totalExtEst(e, data.byEst.get(e.id));
    });
    const locRows = Array.from(loc.values()).sort((a, b) => b.est - a.est || b.ext - a.ext);

    const eqMap = new Map();
    data.ests.forEach((e) => equiposDe(e).forEach((q) => {
      const c = clean(q.tipo) || 'Sin tipo';
      const k = norm(c);
      if (!eqMap.has(k)) eqMap.set(k, { label: c, est: new Set(), n: 0 });
      eqMap.get(k).est.add(e.id);
      eqMap.get(k).n += qty(q);
    }));
    const eqRows = Array.from(eqMap.values()).sort((a, b) => b.est.size - a.est.size || b.n - a.n);
    const sinDet = totalExt - detalladas(data.exts);
    const modeloLabel = (x) => (x.modelo ? (x.marca ? `${x.marca} ${x.modelo}` : x.modelo) : '');

    view.innerHTML = `
      <div class="kpis">
        <div class="kpi"><b>${data.ests.length}</b><span>Establecimientos</span></div>
        <div class="kpi"><b>${totalExt}</b><span>Extintores</span></div>
        <div class="kpi"><b>${empRows.length}</b><span>Empresas</span></div>
      </div>
      ${bars('Marcas más frecuentes', contar(data.exts, (x) => x.marca, w), 'Unidades de extintor', 'st-marcas')}
      ${bars('Modelos más frecuentes', contar(data.exts, modeloLabel, w), 'Unidades de extintor', 'st-modelos')}
      ${bars('Tipos de extintor', contar(data.exts, (x) => x.tipo, w), 'Unidades de extintor', 'st-tipos')}
      ${bars('Capacidades más utilizadas', contar(data.exts, (x) => x.capacidad, w), 'Unidades de extintor', 'st-capacidades')}
      <div class="card" id="st-empresas"><h2>Empresas proveedoras / mantenedoras</h2>
        ${empRows.length ? `<table class="table"><thead><tr><th>Empresa</th><th class="num">Estab.</th><th class="num">Extint.</th></tr></thead><tbody>
          ${empRows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.est.size}</td><td class="num">${r.ext}</td></tr>`).join('')}
        </tbody></table><div class="muted small" style="margin-top:6px">Si un extintor no indica empresa, se le asigna la del establecimiento.</div>` : '<div class="muted">Sin datos todavía.</div>'}
      </div>
      <div class="card" id="st-localidades"><h2>Por localidad</h2>
        ${locRows.length ? `<table class="table"><thead><tr><th>Localidad</th><th class="num">Estab.</th><th class="num">Extint.</th></tr></thead><tbody>
          ${locRows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.est}</td><td class="num">${r.ext}</td></tr>`).join('')}
        </tbody></table>` : '<div class="muted">Sin datos todavía.</div>'}
      </div>
      <div class="card" id="st-equipos"><h2>Equipo adicional</h2>
        ${eqRows.length ? `<table class="table"><thead><tr><th>Equipo</th><th class="num">Estab.</th><th class="num">Unid.</th></tr></thead><tbody>
          ${eqRows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.est.size}</td><td class="num">${r.n}</td></tr>`).join('')}
        </tbody></table>` : '<div class="muted">Sin datos todavía.</div>'}
      </div>
      ${bars('Tipos de negocio', contar(data.ests, (e) => e.tipo), 'Establecimientos', 'st-negocios')}
      ${sinDet ? `<p class="hint">${sinDet} extintores están anotados solo como CANTIDAD (sin modelo): cuentan en los totales, empresas y localidades, pero no en marcas, modelos, tipos ni capacidades.</p>` : ''}
    `;
  }

  /* ---------- Copias de seguridad y exportación ---------- */
  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[";\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function decimalES(n) { return n == null || n === '' ? '' : String(n).replace('.', ','); }

  async function exportCSV() {
    const data = await loadAll();
    const fotos = await DB.getAll('fotos');
    const nFotos = new Map();
    fotos.forEach((f) => nFotos.set(f.ownerId, (nFotos.get(f.ownerId) || 0) + 1));
    const head = ['ID establecimiento', 'Establecimiento', 'Tipo de negocio', 'Dirección', 'Localidad', 'Latitud', 'Longitud',
      'Fecha de visita', 'Empresa (establecimiento)', 'Observaciones establecimiento', 'Fotos establecimiento',
      'Cantidad total de extintores (establecimiento)', 'Equipo adicional',
      'Tipo de extintor', 'Capacidad', 'Marca', 'Modelo', 'Eficacia', 'Cantidad', 'Fabricante', 'Empresa (extintor)',
      'Fecha de fabricación', 'Observaciones extintor', 'Fotos extintor'];
    const rows = [head];
    sortEsts(data.ests).forEach((e) => {
      const base = [e.id, e.nombre, e.tipo, e.direccion, e.localidad, decimalES(e.lat), decimalES(e.lng),
        fmtFecha(e.fechaVisita), e.empresa, e.observaciones, nFotos.get(e.id) || 0,
        totalExtEst(e, data.byEst.get(e.id)), equiposTexto(e)];
      const exts = (data.byEst.get(e.id) || []).sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
      if (!exts.length) rows.push(base.concat(['', '', '', '', '', '', '', '', '', '', '']));
      exts.forEach((x) => rows.push(base.concat([x.tipo, x.capacidad, x.marca, x.modelo, x.eficacia, qty(x),
        x.fabricante, x.empresa, x.fechaFabricacion, x.observaciones, nFotos.get(x.id) || 0])));
    });
    const csv = '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
    download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `registro-pci_${stamp()}.csv`);
    toast('CSV exportado');
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }
  function dataURLToBlob(dataUrl) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl || '');
    if (!m) throw new Error('Fotografía con formato no válido');
    const mime = m[1] || 'image/jpeg';
    if (!m[2]) return new Blob([decodeURIComponent(m[3])], { type: mime });
    const bin = atob(m[3]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  async function exportJSON(incluirFotos) {
    const [ests, exts, fotos] = await Promise.all([DB.getAll('establecimientos'), DB.getAll('extintores'), DB.getAll('fotos')]);
    const header = {
      formato: BACKUP_FORMAT, version: BACKUP_VERSION, app: 'Registro PCI Local', appVersion: APP_VERSION,
      exportado: nowISO(), incluyeFotos: !!incluirFotos,
      totales: { establecimientos: ests.length, extintores: exts.length, fotos: incluirFotos ? fotos.length : 0 },
      establecimientos: ests, extintores: exts,
    };
    // Se construye por partes para no crear una única cadena enorme en memoria.
    const json = JSON.stringify(header);
    const parts = [json.slice(0, -1), ',"fotos":['];
    if (incluirFotos) {
      for (let i = 0; i < fotos.length; i++) {
        const f = fotos[i];
        const rec = { id: f.id, ownerTipo: f.ownerTipo, ownerId: f.ownerId, establecimientoId: f.establecimientoId, tipoMime: f.tipoMime, creado: f.creado, datos: await blobToDataURL(f.blob) };
        parts.push((i ? ',' : '') + JSON.stringify(rec));
      }
    }
    parts.push(']}');
    const blob = new Blob(parts, { type: 'application/json' });
    download(blob, `registro-pci_copia_${stamp()}${incluirFotos ? '' : '_sin-fotos'}.json`);
    localStorage.setItem('ultimaCopia', nowISO());
    toast('Copia de seguridad descargada');
    return blob;
  }

  function validarCopia(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('El archivo no contiene datos válidos.');
    if (obj.formato !== BACKUP_FORMAT) throw new Error('Este archivo no es una copia de Registro PCI Local.');
    if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION) throw new Error('La copia es de una versión más reciente de la aplicación. Actualiza la aplicación antes de importarla.');
    ['establecimientos', 'extintores'].forEach((k) => { if (!Array.isArray(obj[k])) throw new Error(`Falta la lista de ${k} en la copia.`); });
    if (obj.fotos != null && !Array.isArray(obj.fotos)) throw new Error('La lista de fotografías no es válida.');
    obj.fotos = obj.fotos || [];
    const bad = obj.establecimientos.concat(obj.extintores, obj.fotos).find((r) => !r || typeof r.id !== 'string' || !r.id);
    if (bad) throw new Error('Hay registros sin identificador en la copia.');
    return obj;
  }

  async function importJSON(file) {
    let obj;
    try {
      obj = validarCopia(JSON.parse(await file.text()));
    } catch (e) {
      await dialog({ title: 'No se puede importar', html: `<p>${esc(e.message)}</p>`, buttons: [{ label: 'Aceptar', value: 'ok', cls: 'btn-dark' }] });
      return;
    }
    const nExtU = obj.extintores.reduce((s, x) => s + qty(x), 0);
    const modo = await dialog({
      title: 'Importar copia de seguridad',
      html: `<p>Copia del <b>${esc(fmtFecha((obj.exportado || '').slice(0, 10)) || 'fecha desconocida')}</b> con
        ${plural(obj.establecimientos.length, 'establecimiento', 'establecimientos')}, ${plural(nExtU, 'extintor', 'extintores')} y ${plural(obj.fotos.length, 'fotografía', 'fotografías')}.</p>
        <p><b>Combinar</b>: añade la copia a los datos actuales (si un registro existe en ambos, se conserva la versión más reciente).</p>
        <p><b>Reemplazar</b>: borra todos los datos actuales del teléfono y deja solo los de la copia.</p>`,
      buttons: [
        { label: 'Combinar con mis datos', value: 'combinar', cls: 'btn-dark' },
        { label: 'Reemplazar todo', value: 'reemplazar', cls: 'btn-danger' },
        { label: 'Cancelar', value: 'cancel', cls: 'btn-light' },
      ],
    });
    if (modo !== 'combinar' && modo !== 'reemplazar') return;
    if (modo === 'reemplazar') {
      const ok = await confirmar('¿Reemplazar todos los datos?',
        '<p>Se borrarán <b>todos</b> los establecimientos, extintores y fotografías que hay ahora en el teléfono y se sustituirán por los de la copia.</p><p>Si no estás seguro, cancela y haz antes una copia de los datos actuales.</p>',
        'Sí, reemplazar');
      if (!ok) return;
    }

    // Convertir fotos antes de abrir la transacción (debe ser síncrona).
    const fotos = [];
    for (const f of obj.fotos) {
      if (!f.datos) continue;
      try {
        const blob = dataURLToBlob(f.datos);
        fotos.push({ id: f.id, ownerTipo: f.ownerTipo, ownerId: f.ownerId, establecimientoId: f.establecimientoId, tipoMime: f.tipoMime || blob.type, creado: f.creado, blob });
      } catch (e) { /* se omite la foto dañada */ }
    }

    let actuales = null;
    if (modo === 'combinar') {
      const [e, x, f] = await Promise.all([DB.getAll('establecimientos'), DB.getAll('extintores'), DB.getAll('fotos')]);
      actuales = {
        establecimientos: new Map(e.map((r) => [r.id, r])),
        extintores: new Map(x.map((r) => [r.id, r])),
        fotos: new Set(f.map((r) => r.id)),
      };
    }
    const masNuevo = (store, r) => {
      const cur = actuales[store].get(r.id);
      return !cur || (r.actualizado || '') >= (cur.actualizado || '');
    };

    let nEst = 0, nExt = 0, nFot = 0;
    await DB.batch((s) => {
      if (modo === 'reemplazar') { s.establecimientos.clear(); s.extintores.clear(); s.fotos.clear(); }
      obj.establecimientos.forEach((r) => { if (!actuales || masNuevo('establecimientos', r)) { s.establecimientos.put(r); nEst++; } });
      obj.extintores.forEach((r) => { if (!actuales || masNuevo('extintores', r)) { s.extintores.put(r); nExt++; } });
      fotos.forEach((r) => { if (!actuales || !actuales.fotos.has(r.id)) { s.fotos.put(r); nFot++; } });
    });
    requestPersist();
    await dialog({
      title: 'Importación completada',
      html: `<p>${modo === 'reemplazar' ? 'Datos restaurados' : 'Datos combinados'}: ${plural(nEst, 'establecimiento', 'establecimientos')}, ${plural(nExt, 'registro de extintor', 'registros de extintores')} y ${plural(nFot, 'fotografía', 'fotografías')}.</p>`,
      buttons: [{ label: 'Aceptar', value: 'ok', cls: 'btn-dark' }],
    });
    location.hash = '#/';
  }

  async function vCopias() {
    setHeader('Copias y exportación'); setNav('copias');
    const last = localStorage.getItem('ultimaCopia');
    let storage = '';
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        storage = `Espacio usado: ${(est.usage / 1048576).toFixed(1)} MB. Almacenamiento ${persisted ? '<b>protegido</b> (el sistema no lo borrará por falta de espacio)' : 'no protegido todavía (instala la app en la pantalla de inicio para protegerlo)'}.`;
      }
    } catch (e) { /* sin soporte */ }
    const fotosCount = (await DB.getAll('fotos')).length;

    view.innerHTML = `
      <div class="card">
        <h2>Copia de seguridad completa</h2>
        <p class="small muted" style="margin-top:0">Guarda todo (establecimientos, extintores y fotografías) en un archivo JSON. Guárdalo fuera del teléfono (Google Drive, ordenador, correo propio).</p>
        <label class="check"><input type="checkbox" id="chk-fotos" checked> Incluir fotografías (${fotosCount})</label>
        <button type="button" class="btn btn-primary" id="btn-backup">Descargar copia de seguridad</button>
        <p class="small muted" id="last-backup">${last ? `Última copia: ${new Date(last).toLocaleString('es-ES')}` : 'Todavía no has hecho ninguna copia.'}</p>
      </div>
      <div class="card">
        <h2>Restaurar copia de seguridad</h2>
        <p class="small muted" style="margin-top:0">Importa un archivo JSON creado con esta aplicación. Podrás elegir entre combinarlo con tus datos o reemplazarlos.</p>
        <label class="btn btn-dark" for="inp-import">Importar copia (JSON)</label>
        <input class="hidden-input" type="file" id="inp-import" accept=".json,application/json">
      </div>
      <div class="card">
        <h2>Exportar a Excel</h2>
        <p class="small muted" style="margin-top:0">Archivo CSV que se abre directamente en Excel o Google Sheets: una fila por cada modelo de extintor, con los datos del establecimiento.</p>
        <button type="button" class="btn btn-light" id="btn-csv">Exportar CSV para Excel</button>
      </div>
      <div class="card">
        <h2>Información</h2>
        <p class="small muted" style="margin:0">${storage}</p>
        <p class="small muted">Los datos se guardan solo en este teléfono y no se envían a ningún servidor. Versión ${APP_VERSION}.</p>
      </div>`;

    $('#btn-backup').onclick = async (ev) => {
      ev.target.disabled = true;
      try { await exportJSON($('#chk-fotos').checked); $('#last-backup').textContent = `Última copia: ${new Date().toLocaleString('es-ES')}`; }
      catch (e) { toast('Error al crear la copia: ' + e.message, 5000); }
      finally { ev.target.disabled = false; }
    };
    $('#btn-csv').onclick = () => exportCSV().catch((e) => toast('Error al exportar: ' + e.message, 5000));
    $('#inp-import').addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (file) await importJSON(file);
    });
  }

  function notFound() {
    setHeader('No encontrado', '#/');
    view.innerHTML = '<div class="empty">Este registro no existe o ha sido eliminado.<br><br><a href="#/datos">Ir a la base de datos</a></div>';
  }

  /* ====================== Router ====================== */
  const routes = [
    [/^#?\/?$/, () => vHome()],
    [/^#\/nuevo$/, () => vEstForm(null)],
    [/^#\/datos$/, () => vDatos()],
    [/^#\/estadisticas$/, () => vStats()],
    [/^#\/copias$/, () => vCopias()],
    [/^#\/est\/([\w-]+)$/, (m) => vEstDetail(m[1])],
    [/^#\/est\/([\w-]+)\/editar$/, (m) => vEstForm(m[1])],
    [/^#\/est\/([\w-]+)\/editar\/equipo$/, (m) => vEstForm(m[1], true)],
    [/^#\/est\/([\w-]+)\/extintor$/, (m) => vExtForm(null, m[1])],
    [/^#\/ext\/([\w-]+)$/, (m) => vExtForm(m[1])],
  ];

  let renderSeq = 0;
  async function render() {
    const seq = ++renderSeq;
    const hash = location.hash || '#/';
    state.currentHash = hash;
    state.dirty = false;
    document.getElementById('viewer').hidden = true;
    revokeUrls();
    for (const [re, fn] of routes) {
      const m = re.exec(hash);
      if (m) {
        try { await fn(m); } catch (e) {
          console.error(e);
          if (seq === renderSeq) view.innerHTML = `<div class="notice">Se ha producido un error: ${esc(e.message)}</div>`;
        }
        if (seq === renderSeq) { window.scrollTo(0, 0); view.dataset.ready = hash; }
        return;
      }
    }
    notFound();
  }

  let ignoreNext = false;
  window.addEventListener('hashchange', async () => {
    if (ignoreNext) { ignoreNext = false; return; }
    if (state.dirty) {
      const target = location.hash;
      history.pushState(null, '', state.currentHash); // volver a la pantalla actual mientras se decide
      const ok = await dialog({
        title: 'Cambios sin guardar',
        html: '<p>Has modificado datos que aún no se han guardado.</p>',
        buttons: [{ label: 'Salir sin guardar', value: 'salir', cls: 'btn-danger' }, { label: 'Seguir editando', value: 'quedar', cls: 'btn-dark' }],
      });
      if (ok === 'salir') { state.dirty = false; location.hash = target; }
      return;
    }
    render();
  });
  window.addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ====================== Service worker y actualizaciones ====================== */
  function setupSW() {
    if (!('serviceWorker' in navigator)) return;
    const banner = document.getElementById('update-banner');
    // Solo se recarga cuando el usuario pulsa "Actualizar" (nunca en la primera instalación
    // ni a mitad de un formulario).
    let updateRequested = false, refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!updateRequested || refreshing) return;
      refreshing = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const show = (w) => {
        banner.hidden = false;
        document.getElementById('btn-update').onclick = () => {
          if (state.dirty) { toast('Guarda primero los cambios del formulario'); return; }
          updateRequested = true;
          w.postMessage('SKIP_WAITING');
        };
      };
      if (reg.waiting && reg.active) show(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && reg.active && reg.active !== w) show(w);
        });
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch((e) => console.warn('SW no registrado', e));
  }

  /* ====================== Arranque ====================== */
  async function start() {
    try {
      await DB.open();
    } catch (e) {
      view.innerHTML = `<div class="notice">No se puede abrir la base de datos local: ${esc(e.message)}</div>`;
      return;
    }
    requestPersist();
    setupSW();
    render();
  }
  window.RegistroPCI = { version: APP_VERSION };
  start();
})();
