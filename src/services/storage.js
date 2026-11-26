import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import equiposIniciales from '../data/equiposIniciales';

export const STORAGE_KEY = '@inventario_equipos_web';
export const STORAGE_VERSION_KEY = '@inventario_equipos_web_version';
const TRASH_STORAGE_KEY = '@inventario_papelera_v1';
const DATA_VERSION = '2';

function localStorageDisponible() {
  try {
    return Platform.OS === 'web' && typeof window !== 'undefined' && !!window.localStorage;
  } catch (_) {
    return false;
  }
}

export async function leerRaw(clave) {
  if (Platform.OS === 'web') {
    return localStorageDisponible() ? window.localStorage.getItem(clave) : null;
  }
  return AsyncStorage.getItem(clave);
}

export async function escribirRaw(clave, valor) {
  if (Platform.OS === 'web') {
    if (!localStorageDisponible()) throw new Error('localStorage no disponible');
    window.localStorage.setItem(clave, valor);
    return;
  }
  await AsyncStorage.setItem(clave, valor);
}

export async function borrarRaw(clave) {
  if (Platform.OS === 'web') {
    if (localStorageDisponible()) window.localStorage.removeItem(clave);
    return;
  }
  await AsyncStorage.removeItem(clave);
}

function estimarDatosEquipo(nombre = '') {
  const n = nombre.toLowerCase();
  if (n.includes('servidor')) return { precio: 8500000, caracteristicas: 'Servidor empresarial; procesador, memoria RAM y discos dependen de la configuración exacta.' };
  if (n.includes('firewall')) return { precio: 3500000, caracteristicas: 'Firewall de seguridad de red; modelo, licencias y rendimiento no especificados.' };
  if (n.includes('laptop') || n.includes('portátil')) return { precio: 2800000, caracteristicas: 'Computador portátil; procesador, memoria RAM, almacenamiento y pantalla por confirmar.' };
  if (n.includes('pc todo en uno')) return { precio: 3000000, caracteristicas: 'Computador todo en uno; procesador, memoria RAM, almacenamiento y pantalla por confirmar.' };
  if (n.includes('pc escritorio')) return { precio: 2400000, caracteristicas: 'Computador de escritorio; procesador, memoria RAM, almacenamiento y monitor por confirmar.' };
  if (n.includes('monitor')) return { precio: n.includes('27') ? 850000 : 600000, caracteristicas: `Monitor ${n.includes('27') ? '27' : '24'} pulgadas; resolución y puertos por confirmar.` };
  if (n.includes('switch 24')) return { precio: 650000, caracteristicas: 'Switch de red de 24 puertos; velocidad, administración y PoE por confirmar.' };
  if (n.includes('switch 8')) return { precio: 250000, caracteristicas: 'Switch de red de 8 puertos; velocidad, administración y PoE por confirmar.' };
  if (n.includes('ups')) return { precio: 850000, caracteristicas: 'UPS de 1500 VA; autonomía, potencia en vatios y estado de batería por confirmar.' };
  if (n.includes('impresora multifuncional')) return { precio: 1100000, caracteristicas: 'Impresora multifuncional; tecnología, velocidad y conectividad por confirmar.' };
  if (n.includes('impresora de etiquetas')) return { precio: 1200000, caracteristicas: 'Impresora de etiquetas; resolución, ancho de impresión y conectividad por confirmar.' };
  if (n.includes('impresora')) return { precio: 900000, caracteristicas: 'Impresora láser; velocidad, dúplex y conectividad por confirmar.' };
  if (n.includes('escáner') || n.includes('escaner')) return { precio: 750000, caracteristicas: 'Escáner de documentos; resolución y velocidad por confirmar.' };
  if (n.includes('proyector')) return { precio: 2200000, caracteristicas: 'Proyector; resolución, brillo y conectividad por confirmar.' };
  if (n.includes('tablet')) return { precio: 1000000, caracteristicas: 'Tableta; tamaño de pantalla, memoria y conectividad por confirmar.' };
  if (n.includes('cámara')) return { precio: 450000, caracteristicas: 'Cámara IP; resolución, visión nocturna y alimentación por confirmar.' };
  if (n.includes('router')) return { precio: 500000, caracteristicas: 'Router de red; velocidad, puertos y capacidades inalámbricas por confirmar.' };
  if (n.includes('access point')) return { precio: 550000, caracteristicas: 'Punto de acceso Wi-Fi; estándar, bandas y velocidad por confirmar.' };
  if (n.includes('teléfono ip')) return { precio: 450000, caracteristicas: 'Teléfono IP; modelo, líneas y alimentación PoE por confirmar.' };
  if (n.includes('mouse')) return { precio: 70000, caracteristicas: 'Mouse inalámbrico; tipo de conexión y modelo por confirmar.' };
  if (n.includes('teclado')) return { precio: 100000, caracteristicas: 'Teclado; distribución, conexión y modelo por confirmar.' };
  if (n.includes('disco duro')) return { precio: 350000, caracteristicas: 'Disco duro externo; capacidad, interfaz y velocidad por confirmar.' };
  if (n.includes('código de barras')) return { precio: 450000, caracteristicas: 'Lector de código de barras; tipo de lectura y conexión por confirmar.' };
  if (n.includes('webcam')) return { precio: 250000, caracteristicas: 'Webcam; resolución, micrófono y conexión por confirmar.' };
  if (n.includes('parlante') || n.includes('micrófono')) return { precio: 500000, caracteristicas: 'Equipo de audio para conferencias; conexiones y cobertura por confirmar.' };
  return { precio: 0, caracteristicas: 'Especificaciones técnicas por confirmar.' };
}

function completarDatosEstimados(equipos, estimarPreciosFaltantes = false) {
  let actualizado = false;
  const lista = equipos.map((item) => {
    const faltaPrecio = item.precio == null && estimarPreciosFaltantes;
    const faltaDescripcion = !item.caracteristicas?.trim();
    if (!faltaPrecio && !faltaDescripcion) return item;
    const estimado = estimarDatosEquipo(item.nombre);
    actualizado = true;
    return {
      ...item,
      precio: item.precio ?? (estimarPreciosFaltantes ? estimado.precio : null),
      precioTipo: item.precio != null ? (item.precioTipo || 'registrado') : (estimarPreciosFaltantes ? 'estimado' : null),
      caracteristicas: item.caracteristicas?.trim() || estimado.caracteristicas,
    };
  });
  return { lista, actualizado };
}

export async function cargarEquipos() {
  try {
    const [version, raw] = await Promise.all([leerRaw(STORAGE_VERSION_KEY), leerRaw(STORAGE_KEY)]);
    if (raw && version === DATA_VERSION) {
      const parseado = JSON.parse(raw);
      if (Array.isArray(parseado)) {
        const { lista, actualizado } = completarDatosEstimados(parseado);
        if (actualizado) await guardarEquipos(lista);
        return lista;
      }
    }
  } catch (error) {
    console.error('Error al leer datos guardados, se reinicia:', error);
  }
  const { lista } = completarDatosEstimados(equiposIniciales, true);
  try {
    await guardarEquipos(lista);
  } catch (error) {
    console.error('No se pudieron guardar los datos iniciales:', error);
  }
  return lista;
}

export async function guardarEquipos(lista) {
  await escribirRaw(STORAGE_KEY, JSON.stringify(lista));
  await escribirRaw(STORAGE_VERSION_KEY, DATA_VERSION);
}

export async function cargarPapelera() {
  try {
    const raw = await leerRaw(TRASH_STORAGE_KEY);
    const papelera = raw ? JSON.parse(raw) : [];
    return Array.isArray(papelera) ? papelera : [];
  } catch (_) {
    return [];
  }
}

export async function guardarPapelera(lista) {
  await escribirRaw(TRASH_STORAGE_KEY, JSON.stringify(lista));
}
