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


export function esOrdenRegistro(texto = '') {
  const t = normalizar(texto);
  return VERBOS_REGISTRO.some((v) => t.includes(normalizar(v)));
}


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

  let resto = t
    .replace(/^(reg[ií]stra(?:me|lo|la)?|agrega(?:me)?|agr[eé]game|a[nñ]ade(?:me)?|a[nñ]ademe|crea(?:me)?|cr[eé]ame|ingresa(?:me)?|guarda(?:me)?|da\s+de\s+alta|dar\s+de\s+alta|alta\s+de|ponme|mete)\b\s*/i, '')
    .replace(/^(?:un|una|el|la|los|las)\b\s*/i, '')
    .replace(/^(nuevo\s+equipo|nueva\s+entrada)\s*/i, '')
    .trim();

  let precio = null;
  // Busca primero precios con una palabra introductoria o moneda; permite
  // que después del importe haya detalles como «color negro».
  const patronPrecio = /(?:\b(?:de|por|precio|costo|coste|vale|cuesta|a)\s*\$?\s*|\$\s*)(\d{1,3}(?:[.\s,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*(?:cop|pesos|\$)?/i;
  const patronPrecioAgrupado = /\b(\d{1,3}(?:[.\s,]\d{3})+(?:[.,]\d+)?)\s*(?:cop|pesos|\$)?/i;
  const precioMatch = resto.match(patronPrecio) || resto.match(patronPrecioAgrupado);
  if (precioMatch) {
    const raw = precioMatch[1].replace(/\s/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
      precio = Number(raw.replace(/\./g, '').replace(',', '.'));
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) {
      precio = Number(raw.replace(/,/g, ''));
    } else {
      precio = Number(raw.replace(',', '.'));
    }
    if (!Number.isFinite(precio) || precio < 0) precio = null;
    resto = `${resto.slice(0, precioMatch.index)} ${resto.slice(precioMatch.index + precioMatch[0].length)}`.replace(/\s+/g, ' ').trim();
  }

  let caracteristicas = '';
  let ubicacion = '';
  const ubicacionMatch = /\ben\s+/i.exec(resto);
  const antesUbicacion = ubicacionMatch ? resto.slice(0, ubicacionMatch.index).trim() : resto;
  const despuesUbicacion = ubicacionMatch ? resto.slice(ubicacionMatch.index + ubicacionMatch[0].length).trim() : '';
  const patronCaracteristicas = /\b(con|caracteristicas?|descripcion|color)\s*[:\-]?\s+(.+)$/i;
  const caracteristicasAntes = antesUbicacion.match(patronCaracteristicas);
  const caracteristicasDespues = despuesUbicacion.match(patronCaracteristicas);

  if (caracteristicasAntes) {
    const nombreAntes = antesUbicacion.slice(0, caracteristicasAntes.index).trim();
    caracteristicas = `${caracteristicasAntes[1].toLowerCase() === 'color' ? 'Color ' : ''}${caracteristicasAntes[2]}`.trim();
    resto = nombreAntes;
  } else if (caracteristicasDespues) {
    ubicacion = despuesUbicacion.slice(0, caracteristicasDespues.index).trim();
    caracteristicas = `${caracteristicasDespues[1].toLowerCase() === 'color' ? 'Color ' : ''}${caracteristicasDespues[2]}`.trim();
    resto = antesUbicacion;
  } else {
    resto = antesUbicacion;
    if (ubicacionMatch) ubicacion = despuesUbicacion;
  }

  caracteristicas = caracteristicas.replace(/[.,;]+$/, '').trim();
  ubicacion = ubicacion.replace(/[.,;]+$/, '').trim().split(/\s+/)
    .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : '')).join(' ');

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
  if (n.includes('camara')) return { precio: 450000, caracteristicas: 'Cámara IP; resolución, lente y conectividad por confirmar.' };
  if (n.includes('router')) return { precio: 800000, caracteristicas: 'Router de red; puertos, Wi-Fi y rendimiento por confirmar.' };
  if (n.includes('telefono')) return { precio: 350000, caracteristicas: 'Teléfono IP; modelo y funciones por confirmar.' };
  if (n.includes('disco duro') || n.includes('disco externo')) return { precio: 280000, caracteristicas: 'Almacenamiento externo; capacidad e interfaz por confirmar.' };
  if (n.includes('webcam')) return { precio: 250000, caracteristicas: 'Webcam; resolución, micrófono y conexión por confirmar.' };
  return { precio: null, caracteristicas: 'Especificaciones técnicas por confirmar.' };
}


export function distanciaLevenshtein(a = '', b = '') {
  const s = String(a);
  const t = String(b);
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const dp = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) dp[j] = j;

  for (let i = 1; i <= s.length; i++) {
    let anterior = dp[0];
    dp[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const temp = dp[j];
      const costo = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, anterior + costo);
      anterior = temp;
    }
  }
  return dp[t.length];
}


export function puntuarEquipo(equipo = {}, consultaOriginal = '') {
  const consulta = normalizar(consultaOriginal);
  if (!consulta) return 0;

  const campos = {
    codigo: normalizar(equipo.codigo || ''),
    nombre: normalizar(equipo.nombre || ''),
    ubicacion: normalizar(equipo.ubicacion || ''),
    estado: normalizar(equipo.estado || ''),
    caracteristicas: normalizar(equipo.caracteristicas || ''),
  };

  const palabrasConsulta = consulta.split(' ').filter(Boolean);
  let puntajeTotal = 0;

  // Bonus por coincidencia literal en campos clave
  if (campos.codigo === consulta) puntajeTotal += 100;
  if (campos.codigo.includes(consulta)) puntajeTotal += 60;
  if (campos.nombre === consulta) puntajeTotal += 80;
  if (campos.nombre.includes(consulta)) puntajeTotal += 40;
  if (campos.ubicacion.includes(consulta)) puntajeTotal += 25;
  if (campos.estado.includes(consulta)) puntajeTotal += 30;
  if (campos.caracteristicas.includes(consulta)) puntajeTotal += 15;

  // Coincidencia por palabra con tolerancia (fuzzy)
  const todasLasPalabras = `${campos.nombre} ${campos.ubicacion} ${campos.estado} ${campos.caracteristicas}`;
  const palabrasCampo = todasLasPalabras.split(' ').filter(Boolean);

  palabrasConsulta.forEach((palabra) => {
    if (palabra.length < 3) return;
    let mejor = 0;
    palabrasCampo.forEach((pc) => {
      if (pc === palabra) {
        mejor = Math.max(mejor, 30);
      } else if (pc.startsWith(palabra) || palabra.startsWith(pc)) {
        mejor = Math.max(mejor, 20);
      } else if (palabra.length >= 4) {
        const dist = distanciaLevenshtein(palabra, pc);
        const tolerancia = palabra.length >= 6 ? 2 : 1;
        if (dist <= tolerancia) mejor = Math.max(mejor, 15 - dist * 3);
      }
    });
    puntajeTotal += mejor;
  });

  return puntajeTotal;
}


export function buscarEnInventario(equipos = [], consulta = '') {
  const q = normalizar(consulta);
  if (!q) return [];

  const puntuados = equipos
    .map((item) => ({ item, puntaje: puntuarEquipo(item, consulta) }))
    .filter(({ puntaje }) => puntaje > 0)
    .sort((a, b) => b.puntaje - a.puntaje);

  return puntuados.map(({ item }) => item);
}


export function detectarConsultaAgregada(pregunta = '') {
  const texto = normalizar(pregunta);
  if (!texto) return null;

  const pideCantidad = /\b(cuantos|cuantas|numero|cantidad)\b/.test(texto);
  const pideValor = /\b(valor|vale|precio|costo|cuanto dinero|cuanto valen|cuanto cuesta)\b/.test(texto)
    && /\b(total|todo|todos|inventario|conjunto|suma)\b/.test(texto);
  const pideListado = /\b(que|cuales|mostrar|muestra|lista|dime)\b/.test(texto)
    && /\b(estan|esta|hay|tienen|tiene)\b/.test(texto);

  // Estado
  const estadoMap = [
    { clave: 'Operativo', patrones: ['operativo', 'operativos', 'operativa', 'operativas', 'funcionando', 'funciona'] },
    { clave: 'En reparación', patrones: ['reparacion', 'reparando', 'taller', 'averiado', 'averiados', 'danado', 'danados'] },
    { clave: 'Dado de baja', patrones: ['baja', 'descartado', 'descartados', 'retirado', 'retirados', 'obsoleto', 'obsoletos'] },
  ];
  let estado = null;
  for (const { clave, patrones } of estadoMap) {
    if (patrones.some((p) => texto.includes(p))) { estado = clave; break; }
  }

  // Ubicación
  const ubisConocidas = [
    'bodega', 'almacen', 'recepcion', 'gerencia', 'contabilidad', 'auditorio', 'cafeteria',
    'mantenimiento', 'ventas', 'sala de servidores', 'sala de juntas', 'laboratorio de sistemas',
    'recursos humanos', 'soporte tecnico', 'mesa de ayuda', 'oficina admin', 'archivo general',
  ];
  let ubicacion = null;
  for (const u of ubisConocidas) {
    if (texto.includes(u)) { ubicacion = u; break; }
  }

  // Tipo de equipo
  const tiposEquipo = ['laptop', 'portatil', 'monitor', 'impresora', 'servidor', 'router', 'switch', 'ups', 'tablet', 'camara', 'escaner', 'proyector', 'teclado', 'mouse', 'webcam', 'telefono', 'access point', 'firewall', 'disco duro'];
  let tipo = null;
  for (const t of tiposEquipo) {
    if (texto.includes(t)) { tipo = t; break; }
  }

  if (pideValor) {
    if (ubicacion) return { tipo: 'valor_ubicacion', ubicacion };
    if (estado) return { tipo: 'valor_estado', estado };
    return { tipo: 'valor_total' };
  }

  if (pideCantidad || pideListado) {
    if (ubicacion) return { tipo: 'total_ubicacion', ubicacion };
    if (estado) return { tipo: 'total_estado', estado };
    if (tipo) return { tipo: 'cuantos_tipo', categoria: tipo };
    return { tipo: 'total_general' };
  }

  return null;
}

/**
 * Ejecuta una consulta agregada sobre la lista de equipos.
 * Devuelve un texto listo para mostrar al usuario, o null si no aplica.
 */
export function ejecutarConsultaAgregada(consulta, equipos = []) {
  if (!consulta) return null;
  const total = equipos.length;
  const dinero = (v) => '$' + Number(v || 0).toLocaleString('es-CO') + ' COP';

  if (consulta.tipo === 'total_general') {
    return `Hay ${total} equipos en el inventario.`;
  }

  if (consulta.tipo === 'total_estado') {
    const filtrados = equipos.filter((e) => e.estado === consulta.estado);
    return `Hay ${filtrados.length} equipos con estado "${consulta.estado}".`;
  }

  if (consulta.tipo === 'total_ubicacion') {
    const filtrados = equipos.filter((e) => normalizar(e.ubicacion) === normalizar(consulta.ubicacion));
    return `Hay ${filtrados.length} equipos en "${consulta.ubicacion}".`;
  }

  if (consulta.tipo === 'cuantos_tipo') {
    const filtrados = equipos.filter((e) => normalizar(e.nombre).includes(normalizar(consulta.categoria)));
    return `Hay ${filtrados.length} equipos que coinciden con "${consulta.categoria}".`;
  }

  if (consulta.tipo === 'valor_total') {
    const valor = equipos.reduce((acc, e) => acc + (Number(e.precio) || 0), 0);
    return `El valor total del inventario es ${dinero(valor)} (${total} equipos).`;
  }

  if (consulta.tipo === 'valor_estado') {
    const filtrados = equipos.filter((e) => e.estado === consulta.estado);
    const valor = filtrados.reduce((acc, e) => acc + (Number(e.precio) || 0), 0);
    return `El valor total de los equipos en estado "${consulta.estado}" es ${dinero(valor)} (${filtrados.length} equipos).`;
  }

  if (consulta.tipo === 'valor_ubicacion') {
    const filtrados = equipos.filter((e) => normalizar(e.ubicacion) === normalizar(consulta.ubicacion));
    const valor = filtrados.reduce((acc, e) => acc + (Number(e.precio) || 0), 0);
    return `El valor total de "${consulta.ubicacion}" es ${dinero(valor)} (${filtrados.length} equipos).`;
  }

  return null;
}
