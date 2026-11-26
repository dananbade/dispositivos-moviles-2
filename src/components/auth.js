// Autenticación local por roles (sin backend).
// Usuarios de demo — cámbialos o conéctalos a tu API cuando tengas backend.

import { leerRaw, escribirRaw, borrarRaw } from '../services/storage';

const SESSION_KEY = '@inventario_sesion_v1';

/** Roles y permisos */
export const ROLES = {
  admin: {
    id: 'admin',
    nombre: 'Administrador',
    color: '#7C3AED',
    permisos: {
      verInventario: true,
      verDashboard: true,
      crear: true,
      editar: true,
      eliminar: true,
      usarIA: true,
      registrarConIA: true,
    },
  },
  tecnico: {
    id: 'tecnico',
    nombre: 'Técnico',
    color: '#0F766E',
    permisos: {
      verInventario: true,
      verDashboard: true,
      crear: true,
      editar: true,
      eliminar: true,
      usarIA: true,
      registrarConIA: true,
    },
  },
  consulta: {
    id: 'consulta',
    nombre: 'Consulta',
    color: '#2563EB',
    permisos: {
      verInventario: true,
      verDashboard: true,
      crear: false,
      editar: false,
      eliminar: false,
      usarIA: true,
      registrarConIA: false,
    },
  },
};

/**
 * Usuarios de demostración.
 * usuario / contraseña
 *  admin     / admin123
 *  tecnico   / tecnico123
 *  consulta  / consulta123
 */
const USUARIOS = [
  {
    id: 'u1',
    usuario: 'admin',
    password: 'admin123',
    nombre: 'Ana Ramírez',
    rol: 'admin',
  },
  {
    id: 'u2',
    usuario: 'tecnico',
    password: 'tecnico123',
    nombre: 'Carlos Méndez',
    rol: 'tecnico',
  },
  {
    id: 'u3',
    usuario: 'consulta',
    password: 'consulta123',
    nombre: 'Laura Gómez',
    rol: 'consulta',
  },
];

export function obtenerRol(rolId) {
  return ROLES[rolId] || ROLES.consulta;
}

export function tienePermiso(sesion, permiso) {
  if (!sesion?.rol) return false;
  const rol = obtenerRol(sesion.rol);
  return !!rol.permisos?.[permiso];
}


export async function login(usuario, password) {
  const u = String(usuario || '').trim().toLowerCase();
  const p = String(password || '');
  if (!u || !p) {
    return { ok: false, mensaje: 'Escribe usuario y contraseña.' };
  }

  const encontrado = USUARIOS.find(
    (item) => item.usuario.toLowerCase() === u && item.password === p,
  );

  if (!encontrado) {
    return { ok: false, mensaje: 'Usuario o contraseña incorrectos.' };
  }

  const sesion = {
    id: encontrado.id,
    usuario: encontrado.usuario,
    nombre: encontrado.nombre,
    rol: encontrado.rol,
    inicioEn: new Date().toISOString(),
  };

  await escribirRaw(SESSION_KEY, JSON.stringify(sesion));
  return { ok: true, sesion };
}

export async function logout() {
  await borrarRaw(SESSION_KEY);
}

export async function obtenerSesion() {
  try {
    const raw = await leerRaw(SESSION_KEY);
    if (!raw) return null;
    const sesion = JSON.parse(raw);
    if (!sesion?.id || !sesion?.rol) return null;
    return sesion;
  } catch (_) {
    return null;
  }
}

export function listarUsuariosDemo() {
  return USUARIOS.map(({ usuario, password, nombre, rol }) => ({
    usuario,
    password,
    nombre,
    rol,
    rolNombre: obtenerRol(rol).nombre,
  }));
}
