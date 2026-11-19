// Clasificador local de preguntas y órdenes sobre el inventario.
const SINONIMOS = {
  nombre: ['nombre', 'llama', 'llamado', 'codigo', 'identificacion', 'identificar'],
  ubicacion: ['ubicacion', 'donde', 'lugar', 'sitio', 'localizacion', 'encuentra'],
  estado: ['estado', 'condicion', 'operativo', 'reparacion', 'baja', 'funciona', 'funcionamiento'],
  precio: ['precio', 'cuesta', 'costo', 'coste', 'valor', 'vale', 'cuanto', 'pagar'],
  caracteristicas: ['descripcion', 'descripciones', 'caracteristica', 'caracteristicas', 'especificacion', 'especificaciones', 'marca', 'modelo', 'memoria', 'ram', 'almacenamiento', 'capacidad', 'resolucion', 'puertos', 'pulgadas', 'procesador', 'tecnico'],
  responsable: ['responsable', 'asignado', 'asignada', 'usuario', 'encargado', 'dueno', 'propietario'],
  serie: ['serie', 'serial'],
  resumen: ['resumen', 'informacion', 'detalles', 'ficha', 'todo'],
};

const VERBOS_REGISTRO = [
  'registra', 'registrar', 'registrame', 'registralo', 'registra un', 'registra una',
  'agrega', 'agregar', 'agregame', 'agregame un', 'agregame una', 'añade', 'añadir', 'anade', 'anadir', 'anademe',
  'crea', 'crear', 'crea un', 'crea una', 'nuevo equipo', 'nueva entrada',
  'da de alta', 'alta de', 'ingresa', 'ingresar', 'guarda un', 'guardar un',
  'ponme', 'ponme un', 'ponme una', 'mete', 'mete un', 'añademe', 'anade me',
];

export function normalizar(texto = '') {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
}

export function clasificar(pregunta) {
  const texto = normalizar(pregunta);
  const palabras = new Set(texto.split(' ').filter(Boolean));
  const intenciones = Object.entries(SINONIMOS)
    .filter(([, sinonimos]) => sinonimos.some((palabra) => palabras.has(palabra)))
    .map(([intencion]) => intencion);

  if (intenciones.includes('resumen')) {
    return { intencion: 'resumen', intenciones: ['nombre', 'ubicacion', 'estado', 'precio', 'caracteristicas'], ambigua: false, puntuacion: 1 };
  }

  const pideVariosDatos = /\b(y|tambien|ademas|junto|todos|completo|completa)\b/.test(texto);
  const ambigua = intenciones.length > 1 && !pideVariosDatos;
  return {
    intencion: intenciones.length === 1 ? intenciones[0] : null,
    intenciones,
    ambigua,
    puntuacion: intenciones.length ? 1 : 0,
  };
}

/** Detecta si el mensaje es una orden de registro/alta de equipo. */
export function esOrdenRegistro(texto = '') {
  const t = normalizar(texto);
  return VERBOS_REGISTRO.some((v) => t.includes(normalizar(v)));
}

/**
 * Extrae nombre, ubicación y precio de órdenes del tipo:
 * "Registra un portátil Dell en Bodega de 2.500.000"
 * "Agrega laptop HP en Almacén 2 por 1800000"
 * "Registra un monitor Samsung de 850.000"
 */
export function parsearRegistro(textoOriginal = '') {
  const original = String(textoOriginal).trim();
  if (!original) {
    return { esRegistro: false, nombre: '', ubicacion: '', precio: null, caracteristicas: '', faltantes: ['nombre'] };
  }

  const t = original
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const esRegistro = esOrdenRegistro(t);
  if (!esRegistro) {
    return { esRegistro: false, nombre: '', ubicacion: '', precio: null, caracteristicas: '', faltantes: [] };
  }

  // Quitar el verbo inicial y artículos (artículos solo como palabra completa)
  let resto = t
    .replace(
      /^(registra(?:me|lo|la)?|agrega(?:me)?|añade|anade|crea(?:me)?|ingresa(?:me)?|guarda(?:me)?|dar?\s+de\s+alta|alta\s+de)\b\s*(?:\b(?:un|una|el|la|los|las)\b\s+)?/i,
      '',
    )
    .replace(/^(nuevo\s+equipo|nueva\s+entrada)\s*/i, '')
    .trim();

  // Precio: varios formatos (2.500.000 | 2,500,000 | 2500000 | de 2.500.000 | por 2500000 COP)
  let precio = null;
  const precioMatch = resto.match(
    /(?:\b(?:de|por|precio|vale|cuesta|a)\s*)?(\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(?:cop|pesos|\$)?\s*$/i,
  );
  if (precioMatch) {
    const raw = precioMatch[1].replace(/\s/g, '');
    // 2.500.000 o 2.500.000,50 → quitar puntos de miles
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
      precio = Number(raw.replace(/\./g, '').replace(',', '.'));
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) {
      precio = Number(raw.replace(/,/g, ''));
    } else {
      precio = Number(raw.replace(',', '.'));
    }
    if (!Number.isFinite(precio) || precio < 0) precio = null;
    resto = resto.slice(0, precioMatch.index).trim();
  }

  // Características opcionales antes de ubicación: "con 16GB RAM" / "características: ..."
  let caracteristicas = '';
  const conMatch = resto.match(/\b(?:con|caracteristicas?|descripcion)\s*[:\-]?\s+(.+)$/i);
  if (conMatch) {
    caracteristicas = conMatch[1].trim().replace(/[.,;]+$/, '').trim();
    resto = resto.slice(0, conMatch.index).trim();
  }

  // Ubicación: "en X"
  let ubicacion = '';
  const ubiMatch = resto.match(/\ben\s+(.+)$/i);
  if (ubiMatch) {
    ubicacion = ubiMatch[1]
      .trim()
      .replace(/[.,;]+$/, '')
      .trim()
      .split(/\s+/)
      .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : ''))
      .join(' ');
    resto = resto.slice(0, ubiMatch.index).trim();
  }

  // Nombre: lo que queda
  let nombre = resto
    .replace(/^(un|una|el|la)\s+/i, '')
    .replace(/[.,;]+$/, '')
    .trim();

  if (nombre) {
    nombre = nombre
      .split(/\s+/)
      .map((palabra) => (palabra ? palabra.charAt(0).toUpperCase() + palabra.slice(1).toLowerCase() : ''))
      .join(' ');
  }

  // Si no vinieron características en la orden, estimar por nombre
  if (!caracteristicas && nombre) {
    caracteristicas = estimarDatosPorNombre(nombre).caracteristicas || '';
  }

  const faltantes = [];
  if (!nombre) faltantes.push('nombre');
  if (!ubicacion) faltantes.push('ubicacion');

  return {
    esRegistro: true,
    nombre,
    ubicacion,
    precio,
    caracteristicas,
    faltantes,
  };
}

/** Estima características (y precio de referencia) según el nombre del equipo. */
export function estimarDatosPorNombre(nombre = '') {
  const n = String(nombre).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (n.includes('servidor')) return { precio: 8500000, caracteristicas: 'Servidor empresarial; procesador, memoria RAM y discos dependen de la configuración exacta.' };
  if (n.includes('firewall')) return { precio: 3500000, caracteristicas: 'Firewall de seguridad de red; modelo, licencias y rendimiento no especificados.' };
  if (n.includes('laptop') || n.includes('portatil')) return { precio: 2800000, caracteristicas: 'Computador portátil; procesador, memoria RAM, almacenamiento y pantalla por confirmar.' };
  if (n.includes('pc todo en uno')) return { precio: 3000000, caracteristicas: 'Computador todo en uno; procesador, memoria RAM, almacenamiento y pantalla por confirmar.' };
  if (n.includes('pc escritorio')) return { precio: 2400000, caracteristicas: 'Computador de escritorio; procesador, memoria RAM, almacenamiento y monitor por confirmar.' };
  if (n.includes('monitor')) return { precio: n.includes('27') ? 850000 : 600000, caracteristicas: `Monitor ${n.includes('27') ? '27' : '24'} pulgadas; resolución y puertos por confirmar.` };
  if (n.includes('switch 24')) return { precio: 650000, caracteristicas: 'Switch de red de 24 puertos; velocidad, administración y PoE por confirmar.' };
  if (n.includes('switch 8')) return { precio: 250000, caracteristicas: 'Switch de red de 8 puertos; velocidad, administración y PoE por confirmar.' };
  if (n.includes('ups')) return { precio: 850000, caracteristicas: 'UPS de 1500 VA; autonomía, potencia en vatios y estado de batería por confirmar.' };
  if (n.includes('impresora multifuncional')) return { precio: 1100000, caracteristicas: 'Impresora multifuncional; tecnología, velocidad y conectividad por confirmar.' };
  if (n.includes('impresora de etiquetas')) return { precio: 1200000, caracteristicas: 'Impresora de etiquetas; resolución, ancho de impresión y conectividad por confirmar.' };
  if (n.includes('impresora')) return { precio: 900000, caracteristicas: 'Impresora láser; velocidad, dúplex y conectividad por confirmar.' };
  if (n.includes('escaner') || n.includes('escanner')) return { precio: 750000, caracteristicas: 'Escáner de documentos; resolución y velocidad por confirmar.' };
  if (n.includes('proyector')) return { precio: 2200000, caracteristicas: 'Proyector; resolución, brillo y conectividad por confirmar.' };
  if (n.includes('tablet')) return { precio: 1000000, caracteristicas: 'Tableta; tamaño de pantalla, memoria y conectividad por confirmar.' };
  if (n.includes('camara') || n.includes('cámara')) return { precio: 450000, caracteristicas: 'Cámara IP; resolución, lente y conectividad por confirmar.' };
  if (n.includes('router')) return { precio: 800000, caracteristicas: 'Router de red; puertos, Wi‑Fi y rendimiento por confirmar.' };
  if (n.includes('telefono') || n.includes('teléfono')) return { precio: 350000, caracteristicas: 'Teléfono IP; modelo y funciones por confirmar.' };
  if (n.includes('disco duro') || n.includes('disco externo')) return { precio: 280000, caracteristicas: 'Almacenamiento externo; capacidad e interfaz por confirmar.' };
  if (n.includes('webcam')) return { precio: 250000, caracteristicas: 'Webcam; resolución, micrófono y conexión por confirmar.' };
  return { precio: null, caracteristicas: 'Especificaciones técnicas por confirmar.' };
}

/**
 * Busca equipos en todo el inventario por texto libre (nombre o código).
 */
export function buscarEnInventario(equipos = [], consulta = '') {
  const q = normalizar(consulta);
  if (!q) return [];
  return equipos.filter((item) =>
    normalizar(`${item.codigo || ''} ${item.nombre || ''} ${item.ubicacion || ''}`).includes(q),
  );
}
