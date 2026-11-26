const CAMPOS = [
  'codigo', 'nombre', 'ubicacion', 'estado', 'responsable', 'serie', 'fechaCompra', 'fechaAlta',
  'precio', 'caracteristicas', 'proximoMantenimiento', 'mantenimientos',
];

function escaparCSV(valor) {
  const texto = valor == null ? '' : String(valor);
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function equiposAlineasCSV(equipos = []) {
  const filas = [CAMPOS, ...equipos.map((equipo) => CAMPOS.map((campo) => {
    const valor = campo === 'mantenimientos' ? JSON.stringify(equipo[campo] || []) : equipo[campo];
    return escaparCSV(valor);
  }))];
  return `\uFEFF${filas.map((fila) => fila.join(',')).join('\r\n')}`;
}

export function parsearCSV(texto = '') {
  const filas = [];
  let fila = [];
  let celda = '';
  let entreComillas = false;
  const contenido = String(texto).replace(/^\uFEFF/, '');
  for (let i = 0; i < contenido.length; i += 1) {
    const caracter = contenido[i];
    if (entreComillas) {
      if (caracter === '"' && contenido[i + 1] === '"') { celda += '"'; i += 1; }
      else if (caracter === '"') entreComillas = false;
      else celda += caracter;
    } else if (caracter === '"') entreComillas = true;
    else if (caracter === ',') { fila.push(celda); celda = ''; }
    else if (caracter === '\n' || caracter === '\r') {
      if (caracter === '\r' && contenido[i + 1] === '\n') i += 1;
      fila.push(celda); celda = '';
      if (fila.some((valor) => valor.trim())) filas.push(fila);
      fila = [];
    } else celda += caracter;
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila); }
  if (filas.length < 2) return [];
  const encabezados = filas[0].map((valor) => valor.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const aliases = {
    codigo: 'codigo', nombre: 'nombre', ubicacion: 'ubicacion', estado: 'estado',
    responsable: 'responsable', serie: 'serie', numeroserie: 'serie', fechacompra: 'fechaCompra', fechaalta: 'fechaAlta',
    precio: 'precio', caracteristicas: 'caracteristicas', proximomantenimiento: 'proximoMantenimiento',
    mantenimientos: 'mantenimientos',
  };
  return filas.slice(1).map((valores) => {
    const equipo = {};
    encabezados.forEach((encabezado, indice) => {
      const campo = aliases[encabezado];
      if (campo) equipo[campo] = (valores[indice] || '').trim();
    });
    return equipo;
  }).filter((equipo) => equipo.nombre);
}

export function normalizarEquipoImportado(equipo, codigoNuevo) {
  const precioTexto = String(equipo.precio || '').replace(/\./g, '').replace(',', '.');
  const precio = precioTexto && Number.isFinite(Number(precioTexto)) ? Number(precioTexto) : null;
  const estados = ['Operativo', 'En reparación', 'Dado de baja'];
  const estado = estados.find((opcion) => opcion.toLowerCase() === String(equipo.estado || '').toLowerCase()) || 'Operativo';
  let mantenimientos = [];
  try {
    const parseados = typeof equipo.mantenimientos === 'string' ? JSON.parse(equipo.mantenimientos) : equipo.mantenimientos;
    if (Array.isArray(parseados)) mantenimientos = parseados;
  } catch (_) {}
  return {
    id: String(Date.now() + Math.floor(Math.random() * 100000)),
    fechaAlta: String(equipo.fechaAlta || new Date().toISOString().slice(0, 10)).trim(),
    codigo: String(equipo.codigo || codigoNuevo),
    nombre: String(equipo.nombre || '').trim(),
    ubicacion: String(equipo.ubicacion || '').trim(),
    estado,
    responsable: String(equipo.responsable || '').trim(),
    serie: String(equipo.serie || '').trim(),
    fechaCompra: String(equipo.fechaCompra || '').trim(),
    precio,
    precioTipo: precio == null ? null : 'registrado',
    caracteristicas: String(equipo.caracteristicas || '').trim(),
    proximoMantenimiento: String(equipo.proximoMantenimiento || '').trim(),
    mantenimientos,
    fotoUri: '',
  };
}
