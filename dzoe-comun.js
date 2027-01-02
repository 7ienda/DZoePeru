// dzoe-comun.js — reglas compartidas por la tienda, el checkout y el panel

// Precio vigente de una talla: la oferta solo aplica si es menor que el precio de la talla
function dzPrecio(producto, talla) {
  const base = Number(talla && talla.price) || 0;
  const oferta = parseFloat(producto && producto.offer_price) || 0;
  return oferta > 0 && oferta < base ? oferta : base;
}

// Unifica los dos formatos antiguos del carrito (pid/img y id/image)
function dzNormalizar(i) {
  const img = i.img || i.image || '';
  return {
    pid: i.pid != null ? i.pid : (i.id != null ? i.id : (i.productId != null ? i.productId : null)),
    name: i.name, size: i.size || '', sizeIndex: i.sizeIndex != null ? i.sizeIndex : null,
    color: i.color || '', price: Number(i.price) || 0,
    qty: Math.max(1, parseInt(i.qty || i.quantity, 10) || 1), img: img, image: img
  };
}

function dzIndiceTalla(producto, item) {
  const tallas = producto.sizes || [];
  if (item.sizeIndex != null && tallas[item.sizeIndex] && tallas[item.sizeIndex].size === item.size) return item.sizeIndex;
  const iguales = tallas.map((s, i) => i).filter(i => tallas[i].size === item.size);
  if (!iguales.length) return (!item.size && tallas.length === 1) ? 0 : -1;
  return iguales.find(i => tallas[i].stock > 0 && dzPrecio(producto, tallas[i]) === item.price)
      ?? iguales.find(i => tallas[i].stock > 0) ?? iguales[0];
}

// Compara el carrito con los productos reales: corrige precio y cantidad, y marca lo que no se puede vender
function dzRevisarCarrito(carrito, productos) {
  const usado = {};
  let cambios = false;
  const items = carrito.map(original => {
    const item = Object.assign({}, original);
    delete item.problema;
    const p = productos.find(x => item.pid != null ? String(x.id) === String(item.pid) : x.name === item.name);
    if (!p || p.status === 'inactive') { item.problema = 'Este producto ya no está disponible'; return item; }
    const idx = dzIndiceTalla(p, item);
    if (idx < 0) { item.problema = 'Elige la talla otra vez desde la tienda'; return item; }
    const talla = p.sizes[idx];
    const clave = p.id + ':' + idx;
    const libre = (Number(talla.stock) || 0) - (usado[clave] || 0);
    const precio = dzPrecio(p, talla);
    if (libre <= 0) { item.problema = 'Talla agotada'; return item; }
    if (precio <= 0 && !(typeof window !== 'undefined' && window.DZ_SIN_PRECIOS)) { item.problema = 'Precio no disponible, consúltanos'; return item; }
    if (item.qty > libre) { item.qty = libre; cambios = true; }
    if (item.price !== precio) { item.price = precio; cambios = true; }
    usado[clave] = (usado[clave] || 0) + item.qty;
    Object.assign(item, { pid: p.id, name: p.name, size: talla.size || '', sizeIndex: idx, color: p.color || item.color || '' });
    return item;
  });
  return { items, cambios, hayProblemas: items.some(i => i.problema) };
}

// Neutraliza HTML en datos que puede escribir un visitante (pedidos, avisos, etc.)
function dzLimpiar(v) {
  if (typeof v === 'string') {
    if (/^\s*(javascript|data:text)\s*:/i.test(v)) return '';
    return v.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”').replace(/'/g, '’')
            .replace(/`/g, '‘').replace(/\\/g, '/').replace(/&(?=#|\w+;)/g, '＆');
  }
  if (Array.isArray(v)) return v.map(dzLimpiar);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k in v) o[k] = dzLimpiar(v[k]);
    return o;
  }
  return v;
}

function dzLimpiarPedido(pedido) {
  const o = dzLimpiar(pedido);
  if (Array.isArray(o.items)) o.items.forEach(it => {
    if (!it) return;
    ['price', 'qty', 'cost', 'sizeIndex'].forEach(k => {
      if (it[k] != null) it[k] = Number(it[k]) || 0;
    });
  });
  return o;
}

// ── Ocultar precios (se activa desde Panel > Configuración) ──
const DZ_REST = 'https://uxwmodnadidlsfwtshcq.supabase.co/rest/v1/tienda_ajustes?clave=eq.ocultar_precios&select=valor';
const DZ_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4d21vZG5hZGlkbHNmd3RzaGNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAwNzY0MjAsImV4cCI6MjA5NTY1MjQyMH0.V3tNuv2iT9J2WbZbs7bzxf9j9RwF2r-Li4KO_1qQWRo';
const DZ_PRECIO = /S\/\.?\s*\d[\d.,]*|[−-]\d{1,2}%/g;

function dzSinPrecio(texto) { return texto.replace(DZ_PRECIO, 'Consultar'); }

function dzActivarSinPrecios() {
  window.DZ_SIN_PRECIOS = true;
  const css = document.createElement('style');
  css.textContent = '.bc-price-old,.dz-price-old,.digi-price-before,.digi-discount-tag,.sum-line,.sum-total,.sum-total-val,.cart-summary-row,.cart-total-row{display:none!important}';
  document.head.appendChild(css);
  const limpiar = nodo => {
    if (nodo.nodeType === 3) {
      if (/^(SCRIPT|STYLE|TEXTAREA)$/.test(nodo.parentNode && nodo.parentNode.nodeName)) return;
      const nuevo = dzSinPrecio(nodo.nodeValue);
      if (nuevo !== nodo.nodeValue) nodo.nodeValue = nuevo;
    } else if (nodo.nodeType === 1) nodo.childNodes.forEach(limpiar);
  };
  const iniciar = () => {
    limpiar(document.body);
    new MutationObserver(cambios => cambios.forEach(c => {
      if (c.type === 'characterData') limpiar(c.target); else c.addedNodes.forEach(limpiar);
    })).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
  // Los mensajes de WhatsApp tampoco deben llevar precios
  const sinPrecioUrl = u => {
    try {
      const url = new URL(u, location.href);
      if (!/wa\.me|whatsapp\.com/.test(url.host)) return u;
      const t = url.searchParams.get('text');
      if (t) url.searchParams.set('text', dzSinPrecio(t));
      return url.href;
    } catch (e) { return u; }
  };
  const abrir = window.open;
  window.open = (u, ...resto) => abrir.call(window, sinPrecioUrl(u), ...resto);
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) a.href = sinPrecioUrl(a.href);
  }, true);
}

if (typeof window !== 'undefined' && !/mi-cuenta|admin|blog/.test(location.pathname)) {
  let guardado = false;
  try { guardado = localStorage.getItem('dz_ocultar_precios') === '1'; } catch (e) {}
  if (guardado) dzActivarSinPrecios();
  window.dzPreciosListo = fetch(DZ_REST, { headers: { apikey: DZ_KEY, Authorization: 'Bearer ' + DZ_KEY }, cache: 'no-store' })
    .then(r => r.ok ? r.json() : null)
    .then(filas => {
      if (!filas) return guardado;   // sin tabla o sin conexión: se mantiene lo último conocido
      const ocultar = !!(filas[0] && filas[0].valor === true);
      try { localStorage.setItem('dz_ocultar_precios', ocultar ? '1' : '0'); } catch (e) {}
      if (ocultar && !window.DZ_SIN_PRECIOS) dzActivarSinPrecios();
      if (!ocultar && guardado) location.reload();
      return ocultar;
    })
    .catch(() => guardado);
}

if (typeof module !== 'undefined') module.exports = { dzPrecio, dzNormalizar, dzIndiceTalla, dzRevisarCarrito, dzLimpiar, dzLimpiarPedido };
