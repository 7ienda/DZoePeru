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
    if (precio <= 0) { item.problema = 'Precio no disponible, consúltanos'; return item; }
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

if (typeof module !== 'undefined') module.exports = { dzPrecio, dzNormalizar, dzIndiceTalla, dzRevisarCarrito, dzLimpiar, dzLimpiarPedido };
