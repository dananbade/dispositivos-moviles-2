import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as XLSX from 'xlsx';
import { equiposAlineasCSV } from './csv';

function descargarWeb(contenido, nombre, mime) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

async function compartirArchivo(contenido, nombre, mime) {
  if (Platform.OS === 'web') {
    descargarWeb(contenido, nombre, mime);
    return;
  }
  const archivo = new File(Paths.cache, nombre);
  await archivo.write(contenido);
  await Sharing.shareAsync(archivo.uri, { mimeType: mime, dialogTitle: `Exportar ${nombre}` });
}

export async function exportarCSV(equipos) {
  await compartirArchivo(equiposAlineasCSV(equipos), 'inventario.csv', 'text/csv');
}

export async function exportarExcel(equipos) {
  const datos = equipos.map((equipo) => ({
    Código: equipo.codigo,
    Equipo: equipo.nombre,
    Ubicación: equipo.ubicacion,
    Estado: equipo.estado,
    Responsable: equipo.responsable || '',
    Serie: equipo.serie || '',
    'Fecha de compra': equipo.fechaCompra || '',
    'Fecha de alta': equipo.fechaAlta || '',
    'Precio COP': equipo.precio ?? '',
    Características: equipo.caracteristicas || '',
    'Próximo mantenimiento': equipo.proximoMantenimiento || '',
    'Historial de mantenimiento': JSON.stringify(equipo.mantenimientos || []),
  }));
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(datos), 'Inventario');
  const bytes = XLSX.write(libro, { bookType: 'xlsx', type: 'array' });
  await compartirArchivo(bytes, 'inventario.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

function escaparHTML(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[caracter]);
}

export async function exportarPDF(equipos) {
  const filas = equipos.map((equipo) => `<tr>
    <td>${escaparHTML(equipo.codigo)}</td><td>${escaparHTML(equipo.nombre)}</td>
    <td>${escaparHTML(equipo.ubicacion)}</td><td>${escaparHTML(equipo.estado)}</td>
    <td>${escaparHTML(equipo.responsable || '')}</td><td>${escaparHTML(equipo.serie || '')}</td>
    <td>${escaparHTML(equipo.fechaCompra || '')}</td><td>${escaparHTML(equipo.precio ?? '')}</td>
  </tr>`).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:Arial,sans-serif;padding:24px;color:#16332f}h1{font-size:20px}
    table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left}
    th{background:#e7f2f0}@page{size:landscape;margin:12mm}
  </style></head><body><h1>Inventario de equipos</h1><p>${equipos.length} equipos exportados</p>
  <table><thead><tr><th>Código</th><th>Equipo</th><th>Ubicación</th><th>Estado</th><th>Responsable</th><th>Serie</th><th>Compra</th><th>Precio COP</th></tr></thead>
  <tbody>${filas}</tbody></table></body></html>`;
  if (Platform.OS === 'web') {
    await Print.printToFileAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Exportar inventario a PDF' });
}
