import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  ScrollView,
  Platform,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { cargarEquipos, guardarEquipos, cargarPapelera, guardarPapelera } from '../services/storage';
import { programarAlertaMantenimiento } from '../services/notificaciones';
import AsistenteIAImport from '../components/AsistenteIA';
import DashboardInventario from '../components/DashboardInventario';
import ModalDetalleEquipo from '../components/ModalDetalleEquipo';
import { useAgitar } from '../components/useAgitar';
import { obtenerRol, tienePermiso } from '../components/auth';

const FAB_SIZE = 58;
const FAB_MARGIN = 16;

const AsistenteIA = AsistenteIAImport?.default || AsistenteIAImport?.AsistenteIA || AsistenteIAImport;

function siguienteCodigo(lista) {
  const mayor = lista.reduce((max, item) => {
    const n = parseInt(String(item.codigo).replace(/\D/g, ''), 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  return `INV-${String(mayor + 1).padStart(4, '0')}`;
}

export function PantallaInventario(props) {
  return <PantallaAdaptativa {...props} />;
}

export default PantallaInventario;

function PantallaAdaptativa({ sesion = null, onCerrarSesion }) {
  const { width, height } = useWindowDimensions();
  // Sin sesión (uso legacy): acceso completo. Con sesión: permisos del rol.
  const sinSesion = !sesion;
  const rolInfo = obtenerRol(sesion?.rol || 'admin');
  const puedeCrear = sinSesion || tienePermiso(sesion, 'crear');
  const puedeEditar = sinSesion || tienePermiso(sesion, 'editar');
  const puedeEliminar = sinSesion || tienePermiso(sesion, 'eliminar');
  const puedeDashboard = sinSesion || tienePermiso(sesion, 'verDashboard');
  const puedeUsarIA = sinSesion || tienePermiso(sesion, 'usarIA');
  const puedeRegistrarIA = sinSesion || tienePermiso(sesion, 'registrarConIA');

  const [equipos, setEquipos] = useState([]);
  const [papelera, setPapelera] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [nombre, setNombre] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [precio, setPrecio] = useState('');
  const [caracteristicas, setCaracteristicas] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('Todos');
  const [filtroUbicacion, setFiltroUbicacion] = useState('Todas');
  const [precioMin, setPrecioMin] = useState('');
  const [precioMax, setPrecioMax] = useState('');
  const [orden, setOrden] = useState('recientes');
  const [ordenAsc, setOrdenAsc] = useState(true);
  const [idEditando, setIdEditando] = useState(null);
  const [idPendienteEliminar, setIdPendienteEliminar] = useState(null);
  const [mostrarIA, setMostrarIA] = useState(false);
  const [borradorIA, setBorradorIA] = useState(false);
  const [idSeleccionado, setIdSeleccionado] = useState(null);
  const [eliminarPorAgitar, setEliminarPorAgitar] = useState(false);
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);
  const [equipoDetalle, setEquipoDetalle] = useState(null);
  const [vistaActiva, setVistaActiva] = useState('inventario');
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const nombreRef = useRef(null);
  const listaInventarioRef = useRef(null);
  const ubicacionRef = useRef(null);
  const precioRef = useRef(null);
  const timerAviso = useRef(null);

  const numColumns = width >= 1024 ? 3 : width >= 768 ? 2 : 1;
  const fabPos = { x: Math.max(FAB_MARGIN, width - FAB_SIZE - FAB_MARGIN), y: Math.max(FAB_MARGIN, height - FAB_SIZE - FAB_MARGIN - 24) };

  const manejarRuedaInventario = (evento) => {
    if (Platform.OS !== 'web') return;
    const elemento = evento.currentTarget;
    const deltaY = evento.deltaY ?? evento.nativeEvent?.deltaY ?? 0;
    if (!elemento || !deltaY || elemento.scrollHeight <= elemento.clientHeight) return;
    evento.preventDefault?.();
    elemento.scrollTop += deltaY;
  };

  const mostrarAviso = (tipo, texto) => {
    clearTimeout(timerAviso.current);
    setAviso({ tipo, texto });
    timerAviso.current = setTimeout(() => setAviso(null), 4000);
  };

  useEffect(() => {
    let activo = true;
    Promise.all([cargarEquipos(), cargarPapelera()])
      .then(([lista, elementosPapelera]) => {
        if (activo) { setEquipos(lista); setPapelera(elementosPapelera); }
      })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; clearTimeout(timerAviso.current); };
  }, []);

  const guardarEnStorage = async (nuevaLista) => {
    try {
      await guardarEquipos(nuevaLista);
      setEquipos(nuevaLista);
      return true;
    } catch (error) {
      console.error('Error al guardar datos:', error);
      mostrarAviso('error', 'No se pudo guardar en el almacenamiento local.');
      return false;
    }
  };

  const validarFormulario = () => {
    const nuevosErrores = {};
    if (!nombre.trim()) nuevosErrores.nombre = 'Escribe el nombre del equipo.';
    if (!ubicacion.trim()) nuevosErrores.ubicacion = 'Escribe la ubicación del equipo.';
    if (precio.trim() && (!Number.isFinite(Number(precio.replace(',', '.'))) || Number(precio.replace(',', '.')) < 0)) {
      nuevosErrores.precio = 'Ingresa un precio válido igual o mayor que cero.';
    }
    setErrores(nuevosErrores);
    if (nuevosErrores.nombre) nombreRef.current?.focus();
    else if (nuevosErrores.ubicacion) ubicacionRef.current?.focus();
    else if (nuevosErrores.precio) precioRef.current?.focus();
    return Object.keys(nuevosErrores).length === 0;
  };

  const equipoEnEdicion = equipos.find((item) => String(item.id) === String(idEditando));
  const equipoSeleccionado = equipos.find((item) => String(item.id) === String(idSeleccionado));

  const guardarOActualizarEquipo = async () => {
    if (!validarFormulario()) {
      mostrarAviso('error', 'Revisa los campos marcados en rojo.');
      return { ok: false, mensaje: 'Revisa los campos marcados en rojo del formulario.' };
    }
    let resultado;
    let equipoParaAlerta;
    if (idEditando !== null) {
      const codigoEditado = equipoEnEdicion?.codigo || 'Equipo';
      const nuevaLista = equipos.map((item) => {
        if (String(item.id) === String(idEditando)) {
          equipoParaAlerta = { ...item, nombre: nombre.trim(), ubicacion: ubicacion.trim(), precio: precio.trim() ? Number(precio.replace(',', '.')) : null, precioTipo: precio.trim() ? 'registrado' : null, caracteristicas: caracteristicas.trim() };
          return equipoParaAlerta;
        }
        return item;
      });
      const ok = await guardarEnStorage(nuevaLista);
      if (!ok) return { ok: false, mensaje: 'No se pudo guardar en el almacenamiento local.' };
      setIdEditando(null);
      mostrarAviso('ok', `${codigoEditado} actualizado.`);
      resultado = { ok: true, codigo: codigoEditado, nombre: nombre.trim() };
    } else {
      const nuevo = {
        id: String(Date.now()),
        fechaAlta: new Date().toISOString().slice(0, 10),
        codigo: siguienteCodigo(equipos),
        nombre: nombre.trim(),
        ubicacion: ubicacion.trim(),
        estado: 'Operativo',
        precio: precio.trim() ? Number(precio.replace(',', '.')) : null,
        precioTipo: precio.trim() ? 'registrado' : null,
        caracteristicas: caracteristicas.trim(),
        mantenimientos: [],
      };
      equipoParaAlerta = nuevo;
      const nuevaLista = [nuevo, ...equipos];
      const ok = await guardarEnStorage(nuevaLista);
      if (!ok) return { ok: false, mensaje: 'No se pudo guardar en el almacenamiento local.' };
      mostrarAviso('ok', `Equipo ${nuevo.codigo} guardado.`);
      resultado = { ok: true, codigo: nuevo.codigo, nombre: nuevo.nombre };
      setTimeout(() => { listaInventarioRef.current?.scrollToOffset({ offset: 0, animated: true }); nombreRef.current?.focus(); }, 0);
    }
    if (Platform.OS !== 'web' && equipoParaAlerta?.proximoMantenimiento) {
      const alerta = await programarAlertaMantenimiento(equipoParaAlerta).catch(() => ({ ok: false }));
      if (!alerta.ok) mostrarAviso('error', alerta.mensaje || 'El equipo se guardó, pero no se pudo programar la alerta.');
    } else if (Platform.OS !== 'web' && equipoParaAlerta) {
      await programarAlertaMantenimiento(equipoParaAlerta).catch(() => {});
    }
    setNombre(''); setUbicacion(''); setPrecio(''); setCaracteristicas('');
    setErrores({}); setBorradorIA(false); setConfirmarVaciar(false);
    return resultado;
  };

  const prefillFromAsistente = ({ nombre: n, ubicacion: u, precio: p, caracteristicas: c }) => {
    setIdEditando(null); setIdPendienteEliminar(null); setEliminarPorAgitar(false);
    setNombre(n || ''); setUbicacion(u || '');
    setPrecio(p != null && p !== '' ? String(p) : ''); setCaracteristicas(c || '');
    setErrores({}); setBorradorIA(false); setMostrarIA(true);
    mostrarAviso('ok', 'Formulario rellenado por el asistente. Revisa y pulsa Guardar para confirmar.');
    setTimeout(() => { listaInventarioRef.current?.scrollToOffset({ offset: 0, animated: true }); nombreRef.current?.focus(); }, 50);
  };

  const iniciarEdicion = (item) => {
    setNombre(item.nombre); setUbicacion(item.ubicacion);
    setPrecio(item.precio == null ? '' : String(item.precio));
    setCaracteristicas(item.caracteristicas || '');
    setIdEditando(item.id); setIdPendienteEliminar(null);
    setBorradorIA(false); setConfirmarVaciar(false); setErrores({});
    setTimeout(() => { listaInventarioRef.current?.scrollToOffset({ offset: 0, animated: true }); nombreRef.current?.focus(); }, 0);
  };

  const cancelarEdicion = () => {
    setNombre(''); setUbicacion(''); setPrecio(''); setCaracteristicas('');
    setIdEditando(null); setBorradorIA(false); setErrores({});
  };

  const prepararRegistroDesdeAsistente = ({ nombre: nombreOrden, ubicacion: ubicacionOrden, precio: precioOrden, caracteristicas: caracteristicasOrden }) => {
    if (idEditando !== null) return { ok: false, mensaje: 'Hay un equipo en edición. Termina o cancela la edición antes de registrar uno nuevo con el asistente.' };
    setIdPendienteEliminar(null);
    setNombre(nombreOrden || ''); setUbicacion(ubicacionOrden || '');
    setPrecio(precioOrden == null ? '' : String(precioOrden));
    setCaracteristicas(caracteristicasOrden || ''); setErrores({});
    setBusqueda(''); setFiltro('Todos'); setBorradorIA(true);
    setTimeout(() => listaInventarioRef.current?.scrollToOffset({ offset: 0, animated: true }), 0);
    return { ok: true };
  };

  const confirmarRegistroDesdeAsistente = async () => {
    if (idEditando !== null) return { ok: false, mensaje: 'Hay un equipo en edición; no se registró uno nuevo.' };
    return guardarOActualizarEquipo();
  };

  const cancelarRegistroDesdeAsistente = (habiaFormulario = true) => {
    if (!habiaFormulario || idEditando !== null) return;
    setNombre(''); setUbicacion(''); setPrecio(''); setCaracteristicas('');
    setErrores({}); setBorradorIA(false);
  };

  const solicitarEliminarEquipo = (idTarget) => {
    setEliminarPorAgitar(false);
    setIdPendienteEliminar(idTarget);
  };

  const alternarSeleccion = (idTarget) => {
    setIdPendienteEliminar(null); setEliminarPorAgitar(false);
    setIdSeleccionado((actual) => (String(actual) === String(idTarget) ? null : idTarget));
  };

  const agitarParaEliminar = () => {
    if (idSeleccionado === null || idEditando !== null) return;
    const objetivo = equipos.find((item) => String(item.id) === String(idSeleccionado));
    if (!objetivo) return;
    setEliminarPorAgitar(true); setIdPendienteEliminar(objetivo.id);
    mostrarAviso('ok', `Agitaste el celular: confirma si quieres eliminar ${objetivo.codigo}.`);
  };

  const formularioTieneDatos = [nombre, ubicacion, precio, caracteristicas].some((valor) => String(valor).trim() !== '');

  const agitarParaVaciar = () => {
    if (idEditando !== null) return;
    if (!formularioTieneDatos) { mostrarAviso('ok', 'El formulario ya está vacío.'); return; }
    setConfirmarVaciar(true);
  };

  const vaciarFormulario = () => {
    setNombre(''); setUbicacion(''); setPrecio(''); setCaracteristicas('');
    setErrores({}); setBorradorIA(false); setConfirmarVaciar(false);
    mostrarAviso('ok', 'Formulario vaciado.');
    setTimeout(() => nombreRef.current?.focus(), 0);
  };

  const manejarAgitar = () => {
    if (idEditando !== null) return;
    if (idSeleccionado !== null) agitarParaEliminar();
    else agitarParaVaciar();
  };
  useAgitar(manejarAgitar, { activo: idEditando === null });

  const cancelarEliminacion = () => {
    const equipoConservado = equipos.find((item) => String(item.id) === String(idPendienteEliminar));
    setIdPendienteEliminar(null); setEliminarPorAgitar(false);
    if (equipoConservado) mostrarAviso('ok', `${equipoConservado.codigo} se conservó en el inventario.`);
  };

  const confirmarEliminarEquipo = async (idTarget) => {
    const equipoEliminado = equipos.find((item) => String(item.id) === String(idTarget));
    const nuevaLista = equipos.filter((item) => String(item.id) !== String(idTarget));
    if (!equipoEliminado) return;
    const papeleraActualizada = [{ ...equipoEliminado, eliminadoEn: new Date().toISOString() }, ...papelera];
    try {
      await guardarPapelera(papeleraActualizada);
      const ok = await guardarEnStorage(nuevaLista);
      if (!ok) { await guardarPapelera(papelera); return; }
      setPapelera(papeleraActualizada);
      await programarAlertaMantenimiento({ ...equipoEliminado, proximoMantenimiento: '' }).catch(() => {});
    } catch (_) {
      mostrarAviso('error', 'No se pudo mover el equipo a la papelera.');
      return;
    }
    setIdPendienteEliminar(null); setEliminarPorAgitar(false);
    if (String(idSeleccionado) === String(idTarget)) setIdSeleccionado(null);
    if (String(idEditando) === String(idTarget)) cancelarEdicion();
    mostrarAviso('ok', `${equipoEliminado.codigo} se movió a la papelera. Puedes restaurarlo desde esa pestaña.`);
  };

  const restaurarEquipo = async (idTarget) => {
    const equipo = papelera.find((item) => String(item.id) === String(idTarget));
    if (!equipo) return;
    const papeleraActualizada = papelera.filter((item) => String(item.id) !== String(idTarget));
    const codigos = new Set(equipos.map((item) => item.codigo));
    const restaurado = { ...equipo };
    delete restaurado.eliminadoEn;
    if (codigos.has(restaurado.codigo)) restaurado.codigo = siguienteCodigo(equipos);
    try {
      await guardarPapelera(papeleraActualizada);
      const guardado = await guardarEnStorage([restaurado, ...equipos]);
      if (!guardado) {
        await guardarPapelera(papelera);
        return;
      }
      setPapelera(papeleraActualizada);
      if (restaurado.proximoMantenimiento) await programarAlertaMantenimiento(restaurado).catch(() => {});
      mostrarAviso('ok', `${restaurado.codigo} se restauró al inventario.`);
    } catch (_) {
      mostrarAviso('error', 'El equipo volvió al inventario, pero no se pudo actualizar la papelera.');
    }
  };

  const eliminarPermanente = async (idTarget) => {
    const papeleraActualizada = papelera.filter((item) => String(item.id) !== String(idTarget));
    try {
      await guardarPapelera(papeleraActualizada);
      setPapelera(papeleraActualizada);
      mostrarAviso('ok', 'Equipo eliminado definitivamente.');
    } catch (_) {
      mostrarAviso('error', 'No se pudo eliminar el equipo definitivamente.');
    }
  };

  const cambiarEstadoEquipo = async (idTarget, nuevoEstado) => {
    const nuevaLista = equipos.map((item) => String(item.id) === String(idTarget) ? { ...item, estado: nuevoEstado } : item);
    const guardado = await guardarEnStorage(nuevaLista);
    if (guardado) setEquipoDetalle(nuevaLista.find((item) => String(item.id) === String(idTarget)) || null);
  };

  const agregarMantenimiento = async (idTarget, entrada) => {
    const idEquipo = String(idTarget);
    if (!equipos.some((item) => String(item.id) === idEquipo)) {
      return { ok: false, mensaje: 'No se encontró el equipo al que pertenece este mantenimiento.' };
    }
    const nuevaLista = equipos.map((item) => String(item.id) === String(idTarget)
      ? { ...item, mantenimientos: [{ ...entrada, equipoId: String(item.id) }, ...(item.mantenimientos || [])] }
      : item);
    const guardado = await guardarEnStorage(nuevaLista);
    if (!guardado) return { ok: false, mensaje: 'No se pudo guardar el mantenimiento.' };
    setEquipoDetalle(nuevaLista.find((item) => String(item.id) === String(idTarget)) || null);
    mostrarAviso('ok', 'Mantenimiento agregado al historial.');
    return { ok: true };
  };

  const ubicacionesDisponibles = useMemo(() => {
    const set = new Set(equipos.map((e) => e.ubicacion).filter(Boolean));
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [equipos]);

  const equiposFiltrados = useMemo(() => {
    const termino = busqueda.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
    const min = precioMin.trim() === '' ? null : Number(precioMin.replace(',', '.'));
    const max = precioMax.trim() === '' ? null : Number(precioMax.replace(',', '.'));

    const filtrados = equipos.filter((item) => {
      const coincideEstado = filtro === 'Todos' || item.estado === filtro;
      const coincideUbicacion = filtroUbicacion === 'Todas' || item.ubicacion === filtroUbicacion;
      const precioNum = Number(item.precio) || 0;
      const coincideMin = min == null || precioNum >= min;
      const coincideMax = max == null || precioNum <= max;
      const textoEquipo = `${item.codigo} ${item.nombre} ${item.ubicacion} ${item.estado} ${item.caracteristicas || ''}`
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
      const coincideBusqueda = !termino || textoEquipo.includes(termino);
      return coincideEstado && coincideUbicacion && coincideMin && coincideMax && coincideBusqueda;
    });

    const comparar = (a, b) => {
      let cmp = 0;
      if (orden === 'nombre') cmp = a.nombre.localeCompare(b.nombre, 'es');
      else if (orden === 'precio') cmp = (Number(a.precio) || 0) - (Number(b.precio) || 0);
      else if (orden === 'estado') cmp = a.estado.localeCompare(b.estado, 'es');
      else if (orden === 'ubicacion') cmp = (a.ubicacion || '').localeCompare(b.ubicacion || '', 'es');
      else cmp = Number(b.id) - Number(a.id);
      return ordenAsc ? cmp : -cmp;
    };

    return [...filtrados].sort(comparar);
  }, [equipos, filtro, filtroUbicacion, precioMin, precioMax, busqueda, orden, ordenAsc]);

  const abrirDetalle = (item) => setEquipoDetalle(item);
  const cerrarDetalle = () => setEquipoDetalle(null);
  const accionesTarjetaRef = useRef({});
  useEffect(() => {
    accionesTarjetaRef.current = {
      abrirDetalle,
      alternarSeleccion,
      iniciarEdicion,
      solicitarEliminarEquipo,
      cancelarEliminacion,
      confirmarEliminarEquipo,
      cambiarEstadoEquipo,
    };
  });

  const encabezado = (
    <View>
      <View style={styles.searchSection}>
        <Text style={styles.searchLabel}>Buscar en el inventario</Text>
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            testID="buscar-inventario"
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Nombre, código, estado, característica..."
            placeholderTextColor="#7B918D"
            returnKeyType="search"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {busqueda.length > 0 && (
            <Pressable onPress={() => setBusqueda('')} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda" hitSlop={8} style={styles.clearSearchButton}>
              <Text style={styles.clearSearchText}>×</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.filtrosCard}>
        <View style={styles.filtrosHeader}>
          <Text style={styles.filtrosTitulo}>Filtros</Text>
          {(filtro !== 'Todos' || filtroUbicacion !== 'Todas' || precioMin || precioMax || orden !== 'recientes') ? (
            <Pressable
              onPress={() => {
                setFiltro('Todos');
                setFiltroUbicacion('Todas');
                setPrecioMin('');
                setPrecioMax('');
                setOrden('recientes');
                setOrdenAsc(true);
              }}
              style={styles.btnLimpiarFiltros}
              accessibilityRole="button"
              accessibilityLabel="Limpiar todos los filtros"
            >
              <Text style={styles.btnLimpiarFiltrosText}>Limpiar todo</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Lista vertical de filtros */}
        <View style={styles.filtrosLista}>
          <View style={styles.filtroFila}>
            <Text style={styles.filtroFilaLabel}>Estado</Text>
            <View style={styles.filtroFilaOpciones}>
              {['Todos', 'Operativo', 'En reparación', 'Dado de baja'].map((cat) => (
                <Pressable
                  key={cat}
                  style={[styles.opcionLista, filtro === cat && styles.opcionListaSelected]}
                  onPress={() => setFiltro(cat)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.opcionListaText, filtro === cat && styles.opcionListaTextSelected]}>{cat}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.filtroFila}>
            <Text style={styles.filtroFilaLabel}>Ubicación</Text>
            <View style={styles.filtroFilaOpciones}>
              {ubicacionesDisponibles.map((u) => (
                <Pressable
                  key={u}
                  style={[styles.opcionLista, filtroUbicacion === u && styles.opcionListaSelected]}
                  onPress={() => setFiltroUbicacion(u)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.opcionListaText, filtroUbicacion === u && styles.opcionListaTextSelected]} numberOfLines={1}>{u}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.filtroFila}>
            <Text style={styles.filtroFilaLabel}>Precio (COP)</Text>
            <View style={styles.precioFilaLista}>
              <TextInput
                style={[styles.input, styles.inputPrecioLista]}
                value={precioMin}
                onChangeText={(t) => setPrecioMin(t.replace(/[^0-9.,]/g, ''))}
                placeholder="Mínimo"
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
              />
              <Text style={styles.precioSeparador}>a</Text>
              <TextInput
                style={[styles.input, styles.inputPrecioLista]}
                value={precioMax}
                onChangeText={(t) => setPrecioMax(t.replace(/[^0-9.,]/g, ''))}
                placeholder="Máximo"
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
              />
              {(precioMin || precioMax) ? (
                <Pressable onPress={() => { setPrecioMin(''); setPrecioMax(''); }} style={styles.btnLimpiarPrecio}>
                  <Text style={styles.btnLimpiarPrecioText}>×</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={[styles.filtroFila, styles.filtroFilaUltima]}>
            <Text style={styles.filtroFilaLabel}>Ordenar por</Text>
            <View style={styles.filtroFilaOpciones}>
              {[
                { key: 'recientes', label: 'Recientes' },
                { key: 'nombre', label: 'Nombre' },
                { key: 'precio', label: 'Precio' },
                { key: 'estado', label: 'Estado' },
                { key: 'ubicacion', label: 'Ubicación' },
              ].map((opt) => (
                <Pressable
                  key={opt.key}
                  style={[styles.opcionLista, orden === opt.key && styles.opcionListaSelected]}
                  onPress={() => {
                    if (orden === opt.key) setOrdenAsc((v) => !v);
                    else { setOrden(opt.key); setOrdenAsc(true); }
                  }}
                  accessibilityRole="button"
                >
                  <Text style={[styles.opcionListaText, orden === opt.key && styles.opcionListaTextSelected]}>
                    {opt.label}{orden === opt.key ? (ordenAsc ? ' ↑' : ' ↓') : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </View>

      {equipoSeleccionado ? (
        <View testID="panel-agitar" style={styles.shakeCard}>
          <Text style={styles.shakeLabel}>EQUIPO SELECCIONADO</Text>
          <Text style={styles.shakeName}>{equipoSeleccionado.codigo} · {equipoSeleccionado.nombre}</Text>
          {eliminarPorAgitar && String(idPendienteEliminar) === String(equipoSeleccionado.id) ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text style={styles.confirmacionTitulo}>¿Eliminar este equipo?</Text>
              <Text style={styles.confirmacionTexto}>Se quitará del inventario. Esta acción no se puede deshacer.</Text>
              <View style={styles.confirmacionAcciones}>
                <Pressable testID="cancelar-agitar" style={styles.btnCancelarEliminar} onPress={cancelarEliminacion} accessibilityRole="button"><Text style={styles.btnCancelarEliminarTexto}>Cancelar</Text></Pressable>
                <Pressable testID="confirmar-agitar" style={styles.btnConfirmarEliminar} onPress={() => confirmarEliminarEquipo(equipoSeleccionado.id)} accessibilityRole="button"><Text style={styles.btnConfirmarEliminarTexto}>Sí, eliminar equipo</Text></Pressable>
              </View>
            </View>
          ) : (
            <>
              <Text style={styles.shakeHint}>
                {Platform.OS === 'web' ? 'Pulsa "Simular agitar"' : 'Agita el celular o pulsa "Simular agitar"'} para eliminarlo. Se pedirá confirmación.
              </Text>
              <View style={styles.shakeActions}>
                <Pressable testID="quitar-seleccion" style={styles.btnCancelarEliminar} onPress={() => alternarSeleccion(equipoSeleccionado.id)} accessibilityRole="button"><Text style={styles.btnCancelarEliminarTexto}>Quitar selección</Text></Pressable>
                <Pressable testID="simular-agitar" style={styles.btnShake} onPress={agitarParaEliminar} accessibilityRole="button"><Text style={styles.btnShakeText}>Simular agitar</Text></Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}

      {(puedeCrear || (puedeEditar && idEditando !== null)) ? (
      <View style={[styles.formCard, idEditando !== null && styles.formCardEditing, borradorIA && styles.formCardDraft]}>
        <View style={styles.formHeader}>
          <Text style={styles.formTitle}>{idEditando !== null ? 'Editar equipo' : 'Registrar nuevo equipo'}</Text>
          {idEditando !== null && (
            <Pressable onPress={cancelarEdicion} accessibilityRole="button"><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          )}
        </View>

        {idEditando !== null && equipoEnEdicion ? (
          <View style={styles.editContext}>
            <Text style={styles.editContextLabel}>ESTÁS EDITANDO</Text>
            <Text style={styles.editContextName}>{equipoEnEdicion.nombre}</Text>
            <Text style={styles.editContextCode}>{equipoEnEdicion.codigo}</Text>
          </View>
        ) : null}

        {borradorIA && idEditando === null ? (
          <View testID="borrador-asistente" style={styles.draftBanner}>
            <Text style={styles.draftBannerLabel}>BORRADOR DEL ASISTENTE</Text>
            <Text style={styles.draftBannerText}>Aún no se guardó. Confirma en el chat o pulsa Guardar.</Text>
          </View>
        ) : null}

        {confirmarVaciar && idEditando === null ? (
          <View testID="confirmar-vaciar" style={styles.vaciarCard}>
            <Text style={styles.shakeLabel}>AGITASTE EL CELULAR</Text>
            <Text style={styles.shakeName}>¿Vaciar el formulario?</Text>
            <View style={styles.shakeActions}>
              <Pressable testID="cancelar-vaciar" style={styles.btnCancelarEliminar} onPress={() => setConfirmarVaciar(false)}><Text style={styles.btnCancelarEliminarTexto}>Conservar datos</Text></Pressable>
              <Pressable testID="confirmar-vaciar-si" style={styles.btnShake} onPress={vaciarFormulario}><Text style={styles.btnShakeText}>Sí, vaciar</Text></Pressable>
            </View>
          </View>
        ) : null}

        {aviso !== null && (
          <View style={[styles.aviso, aviso.tipo === 'ok' ? styles.avisoOk : styles.avisoError]}>
            <Text style={[styles.avisoText, aviso.tipo === 'ok' ? styles.avisoTextOk : styles.avisoTextError]}>{aviso.texto}</Text>
          </View>
        )}

        <View style={styles.fieldLabelRow}><Text style={styles.fieldLabel}>Nombre del equipo</Text><Text style={styles.requiredLabel}>Obligatorio</Text></View>
        <TextInput
          ref={nombreRef} testID="campo-nombre"
          style={[styles.input, errores.nombre && styles.inputError]}
          placeholder="Ej. Portátil HP ProBook" placeholderTextColor="#94A3B8"
          value={nombre}
          onChangeText={(t) => { setNombre(t); if (errores.nombre) setErrores((e) => ({ ...e, nombre: undefined })); }}
          returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => ubicacionRef.current?.focus()}
        />
        {errores.nombre ? <Text style={styles.errorText}>{errores.nombre}</Text> : null}
        <View style={styles.fieldLabelRow}><Text style={styles.fieldLabel}>Ubicación</Text><Text style={styles.requiredLabel}>Obligatorio</Text></View>
        <TextInput
          ref={ubicacionRef} testID="campo-ubicacion"
          style={[styles.input, errores.ubicacion && styles.inputError]}
          placeholder="Ej. Laboratorio de Sistemas" placeholderTextColor="#94A3B8"
          value={ubicacion}
          onChangeText={(t) => { setUbicacion(t); if (errores.ubicacion) setErrores((e) => ({ ...e, ubicacion: undefined })); }}
          returnKeyType="done" onSubmitEditing={guardarOActualizarEquipo}
        />
        {errores.ubicacion ? <Text style={styles.errorText}>{errores.ubicacion}</Text> : null}

        <View style={styles.fieldLabelRow}><Text style={styles.fieldLabel}>Precio</Text><Text style={styles.optionalLabel}>Opcional · COP</Text></View>
        <TextInput
          ref={precioRef} testID="campo-precio"
          style={[styles.input, errores.precio && styles.inputError]}
          placeholder="Ej. 1250000" placeholderTextColor="#94A3B8"
          value={precio}
          onChangeText={(t) => { setPrecio(t.replace(/[^0-9.,]/g, '')); if (errores.precio) setErrores((e) => ({ ...e, precio: undefined })); }}
          keyboardType="decimal-pad"
        />
        {errores.precio ? <Text style={styles.errorText}>{errores.precio}</Text> : null}

        <View style={styles.fieldLabelRow}><Text style={styles.fieldLabel}>Características</Text><Text style={styles.optionalLabel}>Opcional</Text></View>
        <TextInput
          style={[styles.input, styles.inputMultilinea]}
          placeholder="Marca, modelo, memoria, capacidad..." placeholderTextColor="#94A3B8"
          value={caracteristicas} onChangeText={setCaracteristicas}
          multiline numberOfLines={3} textAlignVertical="top"
        />

        <Pressable testID="boton-guardar" style={[styles.btnPrimary, idEditando !== null && styles.btnWarning]} onPress={guardarOActualizarEquipo}>
          <Text style={styles.btnPrimaryText}>{idEditando !== null ? 'Actualizar Registro' : borradorIA ? 'Confirmar y guardar' : 'Guardar'}</Text>
        </Pressable>

        {idEditando === null ? (
          <View style={styles.vaciarFila}>
            <Text style={styles.vaciarAyuda}>
              {Platform.OS === 'web' ? 'Con el celular, agitar vacía el formulario.' : 'Agita el celular para vaciar el formulario.'}
            </Text>
            <Pressable testID="simular-vaciar" style={styles.btnVaciar} onPress={agitarParaVaciar}>
              <Text style={styles.btnVaciarText}>Vaciar (simular agitar)</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      ) : (
        <View style={styles.soloLecturaCard}>
          <Text style={styles.soloLecturaTitulo}>Modo solo lectura</Text>
          <Text style={styles.soloLecturaText}>
            Tu rol ({rolInfo.nombre}) no permite registrar ni editar equipos.
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Barra de usuario logueado */}
      {sesion ? (
        <View style={styles.userBar}>
          <View style={styles.userBarLeft}>
            <View style={[styles.userAvatar, { backgroundColor: (rolInfo.color || '#0F766E') + '22' }]}>
              <Text style={[styles.userAvatarText, { color: rolInfo.color || '#0F766E' }]}>
                {(sesion.nombre || sesion.usuario || '?').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={styles.userMeta}>
              <Text style={styles.userName} numberOfLines={1}>{sesion.nombre || sesion.usuario}</Text>
              <View style={styles.userRolRow}>
                <View style={[styles.userRolBadge, { backgroundColor: (rolInfo.color || '#0F766E') + '18' }]}>
                  <Text style={[styles.userRolText, { color: rolInfo.color || '#0F766E' }]}>{rolInfo.nombre}</Text>
                </View>
              </View>
            </View>
          </View>
          {typeof onCerrarSesion === 'function' ? (
            <Pressable
              testID="cerrar-sesion"
              style={styles.btnLogout}
              onPress={onCerrarSesion}
              accessibilityRole="button"
              accessibilityLabel="Cerrar sesión"
            >
              <Text style={styles.btnLogoutText}>Salir</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.tabsBar}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: vistaActiva === 'inventario' }}
          style={[styles.tab, vistaActiva === 'inventario' && styles.tabActive]}
          onPress={() => setVistaActiva('inventario')}>
          <Text style={[styles.tabText, vistaActiva === 'inventario' && styles.tabTextActive]}>Inventario</Text>
        </Pressable>
        {puedeDashboard ? (
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: vistaActiva === 'dashboard' }}
            style={[styles.tab, vistaActiva === 'dashboard' && styles.tabActive]}
            onPress={() => { setVistaActiva('dashboard'); setMostrarIA(false); }}>
            <Text style={[styles.tabText, vistaActiva === 'dashboard' && styles.tabTextActive]}>Dashboard</Text>
          </Pressable>
        ) : null}
        {puedeEliminar ? (
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: vistaActiva === 'papelera' }}
            style={[styles.tab, vistaActiva === 'papelera' && styles.tabActive]}
            onPress={() => { setVistaActiva('papelera'); setMostrarIA(false); }}>
            <Text style={[styles.tabText, vistaActiva === 'papelera' && styles.tabTextActive]}>Papelera ({papelera.length})</Text>
          </Pressable>
        ) : null}
      </View>

      {vistaActiva === 'inventario' ? (
        cargando ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0F766E" />
            <Text style={styles.loadingText}>Cargando inventario…</Text>
            {[1, 2, 3].map((i) => (
              <View key={i} style={styles.skeletonCard}>
                <View style={styles.skeletonLineShort} />
                <View style={styles.skeletonLineLong} />
                <View style={styles.skeletonLineMedium} />
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            key={numColumns}
            ref={listaInventarioRef}
            data={equiposFiltrados}
            style={[styles.listaInventario, Platform.OS === 'web' && styles.listaInventarioWeb]}
            nestedScrollEnabled scrollEventThrottle={16} scrollEnabled
            onWheel={manejarRuedaInventario}
            numColumns={numColumns}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.scrollContainer}
            columnWrapperStyle={numColumns > 1 ? styles.rowWrapper : undefined}
            showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            initialNumToRender={Math.max(6, numColumns * 4)}
            maxToRenderPerBatch={Math.max(6, numColumns * 4)}
            windowSize={7}
            removeClippedSubviews={Platform.OS !== 'web'}
            ListHeaderComponent={encabezado}
            renderItem={({ item }) => (
              <EquipoInventarioCard
                item={item}
                numColumns={numColumns}
                idSeleccionado={idSeleccionado}
                idPendienteEliminar={idPendienteEliminar}
                eliminarPorAgitar={eliminarPorAgitar}
                puedeEditar={puedeEditar}
                puedeEliminar={puedeEliminar}
                accionesRef={accionesTarjetaRef}
              />
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyIcon}>🔍</Text>
                <Text style={styles.emptyTitle}>
                  {busqueda.trim() || filtro !== 'Todos' || filtroUbicacion !== 'Todas' || precioMin || precioMax
                    ? 'No encontramos equipos con esos filtros'
                    : 'Aún no hay equipos registrados'}
                </Text>
                <Text style={styles.emptyText}>
                  {busqueda.trim() || filtro !== 'Todos' || filtroUbicacion !== 'Todas' || precioMin || precioMax
                    ? 'Prueba a cambiar la búsqueda o limpiar los filtros.'
                    : 'Usa el formulario de arriba para registrar el primero.'}
                </Text>
                {(busqueda || filtro !== 'Todos' || filtroUbicacion !== 'Todas' || precioMin || precioMax) ? (
                  <Pressable
                    style={styles.emptyButton}
                    onPress={() => { setBusqueda(''); setFiltro('Todos'); setFiltroUbicacion('Todas'); setPrecioMin(''); setPrecioMax(''); }}
                  >
                    <Text style={styles.emptyButtonText}>Limpiar filtros</Text>
                  </Pressable>
                ) : null}
              </View>
            }
          />
        )
      ) : vistaActiva === 'dashboard' ? (
        <ScrollView style={styles.dashboardScroll} contentContainerStyle={styles.dashboardContent} showsVerticalScrollIndicator={false}>
          <DashboardInventario equipos={equipos} />
        </ScrollView>
      ) : (
        <FlatList
          data={papelera}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.scrollContainer}
          ListHeaderComponent={<View style={styles.papeleraHeader}><Text style={styles.papeleraTitulo}>Equipos eliminados</Text><Text style={styles.papeleraAyuda}>Puedes restaurar un equipo o eliminarlo definitivamente.</Text></View>}
          ListEmptyComponent={<View style={styles.emptyContainer}><Text style={styles.emptyTitle}>La papelera está vacía</Text><Text style={styles.emptyText}>Los equipos que elimines aparecerán aquí.</Text></View>}
          renderItem={({ item }) => (
            <View style={styles.papeleraCard}>
              <View style={styles.papeleraInfo}><Text style={styles.papeleraCodigo}>{item.codigo}</Text><Text style={styles.papeleraNombre}>{item.nombre}</Text><Text style={styles.papeleraFecha}>Eliminado: {item.eliminadoEn ? new Date(item.eliminadoEn).toLocaleDateString('es-CO') : '—'}</Text></View>
              <View style={styles.papeleraAcciones}>
                <Pressable style={styles.papeleraRestaurar} onPress={() => restaurarEquipo(item.id)} accessibilityRole="button"><Text style={styles.papeleraRestaurarTexto}>Restaurar</Text></Pressable>
                <Pressable style={styles.papeleraBorrar} onPress={() => eliminarPermanente(item.id)} accessibilityRole="button"><Text style={styles.papeleraBorrarTexto}>Eliminar definitivamente</Text></Pressable>
              </View>
            </View>
          )}
        />
      )}

      {/* Burbuja fija de IA en la esquina inferior derecha */}
      {vistaActiva === 'inventario' && puedeUsarIA && fabPos ? (
        <Pressable
          testID="alternar-asistente-ia"
          accessibilityRole="button"
          accessibilityLabel={mostrarIA ? 'Cerrar asistente de inventario' : 'Abrir asistente de inventario'}
          onPress={() => setMostrarIA((actual) => !actual)}
          style={[
            styles.chatFab,
            Platform.OS === 'web' && styles.chatFabWeb,
            mostrarIA && styles.chatFabActive,
          ]}
        >
          <Text style={styles.chatFabIcon}>{mostrarIA ? '×' : '💬'}</Text>
          <Text style={styles.chatFabLabel}>{mostrarIA ? 'Cerrar' : 'IA'}</Text>
        </Pressable>
      ) : null}

      {/* PANEL DEL CHAT — cerca de la burbuja */}
      {vistaActiva === 'inventario' && puedeUsarIA && mostrarIA && fabPos ? (
        <View
          style={[
            styles.chatPanel,
            Platform.OS === 'web' && styles.chatPanelWeb,
            (() => {
              const panelW = Math.min(400, width - 24);
              const panelH = Math.min(520, Math.max(320, height - 140));
              // Intenta abrir hacia arriba si la burbuja está abajo; si no, hacia abajo
              let top = fabPos.y - panelH - 10;
              if (top < 12) top = fabPos.y + FAB_SIZE + 10;
              if (top + panelH > height - 12) top = Math.max(12, height - panelH - 12);
              let left = fabPos.x + FAB_SIZE - panelW;
              if (left < 12) left = 12;
              if (left + panelW > width - 12) left = width - panelW - 12;
              return {
                width: panelW,
                height: panelH,
                left,
                top,
                right: undefined,
              };
            })(),
          ]}
        >
          <View style={styles.chatHeader}>
            <View style={styles.chatAvatar}><Text style={styles.chatAvatarText}>IA</Text></View>
            <View style={styles.chatHeaderCopy}>
              <Text style={styles.chatTitle}>Asistente de inventario</Text>
              <Text style={styles.chatSubtitle}>Asistente de inventario</Text>
            </View>
            <Pressable testID="cerrar-asistente-ia" style={styles.chatCloseButton} onPress={() => setMostrarIA(false)}>
              <Text style={styles.chatCloseText}>×</Text>
            </Pressable>
          </View>
          {typeof AsistenteIA === 'function' ? (
            <AsistenteIA
              equipos={equipos}
              onPrefillForm={puedeRegistrarIA ? prefillFromAsistente : undefined}
              onPrepararRegistro={puedeRegistrarIA ? prepararRegistroDesdeAsistente : undefined}
              onConfirmarRegistro={puedeRegistrarIA ? confirmarRegistroDesdeAsistente : undefined}
              onCancelarRegistro={puedeRegistrarIA ? cancelarRegistroDesdeAsistente : undefined}
            />
          ) : (
            <View style={{ padding: 16 }}>
              <Text style={{ color: '#B91C1C', fontWeight: '700' }}>No se pudo cargar el asistente.</Text>
            </View>
          )}
        </View>
      ) : null}

      <ModalDetalleEquipo
        visible={equipoDetalle !== null}
        equipo={equipoDetalle}
        onCerrar={cerrarDetalle}
        onEditar={(item) => { cerrarDetalle(); iniciarEdicion(item); }}
        onEliminar={(item) => { cerrarDetalle(); solicitarEliminarEquipo(item.id); }}
        onSeleccionar={(item) => { cerrarDetalle(); alternarSeleccion(item.id); }}
        onCambiarEstado={cambiarEstadoEquipo}
        onAgregarMantenimiento={agregarMantenimiento}
        puedeEditar={puedeEditar}
        puedeEliminar={puedeEliminar}
      />
    </View>
  );
}

const EquipoInventarioCard = React.memo(function EquipoInventarioCard({
  item,
  numColumns,
  idSeleccionado,
  idPendienteEliminar,
  eliminarPorAgitar,
  puedeEditar,
  puedeEliminar,
  accionesRef,
}) {
  const colorEstado = item.estado === 'Operativo' ? '#059669' : item.estado === 'En reparación' ? '#D97706' : '#DC2626';
  const bgBadge = item.estado === 'Operativo' ? '#ECFDF5' : item.estado === 'En reparación' ? '#FFFBEB' : '#FEF2F2';
  const bordeEstado = item.estado === 'Operativo' ? '#10B981' : item.estado === 'En reparación' ? '#F59E0B' : '#EF4444';
  const seleccionado = String(idSeleccionado) === String(item.id);
  return (
    <Pressable
      onPress={() => accionesRef.current.abrirDetalle(item)}
      style={[styles.itemCard, seleccionado && styles.itemCardSelected, { borderLeftColor: bordeEstado, width: numColumns === 3 ? '32.3%' : numColumns === 2 ? '48.5%' : '100%' }]}
    >
      <View style={styles.itemHeader}>
        <Text style={styles.itemCode}>{item.codigo}</Text>
        <View style={[styles.badge, { backgroundColor: bgBadge }]}>
          <Text style={[styles.badgeText, { color: colorEstado }]}>{item.estado}</Text>
        </View>
      </View>
      {puedeEditar ? (
        <Pressable
          style={styles.cambiarEstadoButton}
          onPress={(evento) => {
            evento.stopPropagation?.();
            const estados = ['Operativo', 'En reparación', 'Dado de baja'];
            const siguiente = estados[(estados.indexOf(item.estado) + 1) % estados.length];
            accionesRef.current.cambiarEstadoEquipo(item.id, siguiente);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Cambiar estado de ${item.codigo}; actual ${item.estado}`}
        >
          <Text style={styles.cambiarEstadoText}>Cambiar estado</Text>
        </Pressable>
      ) : null}
      <Text style={styles.itemName}>{item.nombre}</Text>
      <View style={styles.itemLocationBox}>
        <Text style={styles.itemLocationIcon}>⌖</Text>
        <Text style={styles.itemLocation}>{item.ubicacion}</Text>
      </View>
      <View style={styles.itemInfoBox}>
        <Text style={styles.itemDetailLabel}>VALOR {item.precioTipo === 'estimado' ? 'ESTIMADO' : 'REGISTRADO'}</Text>
        <Text style={styles.itemPrice}>{item.precio == null || item.precio === '' ? 'Sin registrar' : '$' + Number(item.precio).toLocaleString('es-CO') + ' COP'}</Text>
        <Text style={styles.itemDetailLabel}>CARACTERÍSTICAS</Text>
        <Text style={styles.itemDetail}>{item.caracteristicas?.trim() || 'Por confirmar'}</Text>
      </View>
      <View style={styles.itemActions}>
        <Pressable testID={`seleccionar-${item.codigo}`} style={[styles.btnSelect, seleccionado && styles.btnSelectActive]} onPress={(ev) => { ev.stopPropagation?.(); accionesRef.current.alternarSeleccion(item.id); }}>
          <Text style={[styles.btnSelectText, seleccionado && styles.btnSelectTextActive]}>{seleccionado ? 'Seleccionado' : 'Seleccionar'}</Text>
        </Pressable>
        {puedeEditar ? <Pressable style={styles.btnEdit} onPress={(ev) => { ev.stopPropagation?.(); accionesRef.current.iniciarEdicion(item); }}><Text style={styles.btnEditText}>Editar</Text></Pressable> : null}
        {puedeEliminar ? <Pressable style={styles.btnDelete} onPress={(ev) => { ev.stopPropagation?.(); accionesRef.current.solicitarEliminarEquipo(item.id); }}><Text style={styles.btnDeleteText}>Eliminar</Text></Pressable> : null}
      </View>
      {String(idPendienteEliminar) === String(item.id) && !(eliminarPorAgitar && seleccionado) ? (
        <View style={styles.confirmacionEliminar}>
          <Text style={styles.confirmacionTitulo}>¿Eliminar este equipo?</Text>
          <Text style={styles.confirmacionTexto}>{item.nombre} ({item.codigo}) se moverá a la papelera y podrás restaurarlo.</Text>
          <View style={styles.confirmacionAcciones}>
            <Pressable style={styles.btnCancelarEliminar} onPress={(ev) => { ev.stopPropagation?.(); accionesRef.current.cancelarEliminacion(); }}><Text style={styles.btnCancelarEliminarTexto}>Cancelar</Text></Pressable>
            <Pressable style={styles.btnConfirmarEliminar} onPress={(ev) => { ev.stopPropagation?.(); accionesRef.current.confirmarEliminarEquipo(item.id); }}><Text style={styles.btnConfirmarEliminarTexto}>Sí, eliminar equipo</Text></Pressable>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F7F6', position: 'relative' },

  userBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  userBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: { fontSize: 16, fontWeight: '900' },
  userMeta: { flex: 1, minWidth: 0, gap: 3 },
  userName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  userRolRow: { flexDirection: 'row', alignItems: 'center' },
  userRolBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
  userRolText: { fontSize: 10, fontWeight: '800' },
  btnLogout: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  btnLogoutText: { color: '#B91C1C', fontSize: 12, fontWeight: '700' },
  soloLecturaCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  soloLecturaTitulo: { fontSize: 13, fontWeight: '800', color: '#334155', marginBottom: 4 },
  soloLecturaText: { fontSize: 12, color: '#64748B', lineHeight: 18 },

  chatFab: {
    position: 'absolute',
    right: FAB_MARGIN,
    bottom: FAB_MARGIN + 24,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F766E',
    borderWidth: 3,
    borderColor: '#D9F4EE',
    elevation: 12,
    zIndex: 1000,
    shadowColor: '#134E4A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  chatFabWeb: { position: 'fixed' },
  chatFabActive: {
    backgroundColor: '#B45309',
    borderColor: '#FDE68A',
  },
  chatFabPressed: { transform: [{ scale: 0.95 }], opacity: 0.9 },
  chatFabIcon: { fontSize: 22, lineHeight: 26 },
  chatFabLabel: { color: '#FFFFFF', fontSize: 9, fontWeight: '800', marginTop: -1 },

  chatPanel: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CDE5E0',
    backgroundColor: '#FFFFFF',
    elevation: 14,
    zIndex: 999,
    shadowColor: '#123B35',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
  },
  chatPanelWeb: { position: 'fixed' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#0F766E' },
  chatAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#D9F4EE', alignItems: 'center', justifyContent: 'center' },
  chatAvatarText: { color: '#0F766E', fontSize: 13, fontWeight: '900' },
  chatHeaderCopy: { flex: 1, gap: 2 },
  chatTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  chatSubtitle: { color: '#D5F1EB', fontSize: 11 },
  chatCloseButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF24' },
  chatCloseText: { color: '#FFFFFF', fontSize: 26, lineHeight: 30, fontWeight: '400' },

  scrollContainer: { padding: 12, paddingBottom: 30, maxWidth: 1400, alignSelf: 'center', width: '100%' },
  listaInventario: { flex: 1, minHeight: 0 },
  listaInventarioWeb: { overflowY: 'auto', overscrollBehaviorY: 'contain', touchAction: 'pan-y' },

  tabsBar: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  papeleraHeader: { padding: 16, paddingBottom: 8 },
  papeleraTitulo: { color: '#0F172A', fontSize: 18, fontWeight: '800' },
  papeleraAyuda: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 4 },
  papeleraCard: { marginHorizontal: 14, marginTop: 8, marginBottom: 6, padding: 14, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', gap: 12 },
  papeleraInfo: { gap: 3 },
  papeleraCodigo: { color: '#0F766E', fontSize: 11, fontWeight: '800' },
  papeleraNombre: { color: '#0F172A', fontSize: 15, fontWeight: '700' },
  papeleraFecha: { color: '#64748B', fontSize: 11 },
  papeleraAcciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  papeleraRestaurar: { minHeight: 40, paddingHorizontal: 14, borderRadius: 9, justifyContent: 'center', backgroundColor: '#0F766E' },
  papeleraRestaurarTexto: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  papeleraBorrar: { minHeight: 40, paddingHorizontal: 14, borderRadius: 9, justifyContent: 'center', backgroundColor: '#FEF2F2' },
  papeleraBorrarTexto: { color: '#B91C1C', fontWeight: '800', fontSize: 11 },
  tab: { paddingHorizontal: 16, paddingVertical: 10, borderTopLeftRadius: 10, borderTopRightRadius: 10, marginBottom: -1, borderWidth: 1, borderColor: 'transparent' },
  tabActive: { backgroundColor: '#F2F7F6', borderColor: '#E2E8F0', borderBottomColor: '#F2F7F6' },
  tabText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  tabTextActive: { color: '#0F766E' },

  dashboardScroll: { flex: 1, minHeight: 0, backgroundColor: '#F2F7F6' },
  dashboardContent: { padding: 12, paddingBottom: 100, maxWidth: 1400, alignSelf: 'center', width: '100%' },

  loadingContainer: { flex: 1, padding: 16, gap: 12, alignItems: 'center' },
  loadingText: { color: '#475569', fontSize: 13, marginBottom: 8 },
  skeletonCard: { width: '100%', maxWidth: 420, padding: 16, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  skeletonLineShort: { height: 12, width: '30%', backgroundColor: '#E2E8F0', borderRadius: 6 },
  skeletonLineLong: { height: 16, width: '80%', backgroundColor: '#E2E8F0', borderRadius: 6 },
  skeletonLineMedium: { height: 12, width: '60%', backgroundColor: '#E2E8F0', borderRadius: 6 },

  formCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  formCardEditing: { borderColor: '#0F766E', borderWidth: 2, backgroundColor: '#F0FDFA' },
  formCardDraft: { borderColor: '#F59E0B', borderWidth: 2, backgroundColor: '#FFFDF5' },
  draftBanner: { padding: 12, marginBottom: 12, borderRadius: 10, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: '#FEF3C7' },
  draftBannerLabel: { color: '#92400E', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  draftBannerText: { color: '#78350F', fontSize: 12, lineHeight: 18, marginTop: 3 },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  editContext: { padding: 12, marginBottom: 12, borderRadius: 10, borderWidth: 1, borderColor: '#99D7CC', backgroundColor: '#E4F7F2' },
  editContextLabel: { color: '#0F766E', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  editContextName: { color: '#164E45', fontSize: 15, lineHeight: 20, fontWeight: '800', marginTop: 3 },
  editContextCode: { color: '#35635C', fontSize: 11, lineHeight: 16, marginTop: 3 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5, gap: 8 },
  fieldLabel: { color: '#263F3A', fontSize: 12, fontWeight: '700' },
  requiredLabel: { color: '#B5473D', fontSize: 10, fontWeight: '700' },
  optionalLabel: { color: '#718985', fontSize: 10, fontWeight: '600' },
  searchSection: { marginBottom: 12 },
  searchLabel: { color: '#35635C', fontSize: 12, fontWeight: '800', marginBottom: 6, marginLeft: 2 },
  searchBox: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFD9D4', borderRadius: 12 },
  searchIcon: { color: '#0F766E', fontSize: 24, lineHeight: 28, fontWeight: '700' },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10, fontSize: 14, color: '#16332F' },
  clearSearchButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E7F2F0' },
  clearSearchText: { color: '#35635C', fontSize: 21, lineHeight: 24, fontWeight: '600' },

  filtrosCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 0,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#D7E8E4',
    overflow: 'hidden',
    shadowColor: '#164E45',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  filtrosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#F0FDFA',
    borderBottomWidth: 1,
    borderBottomColor: '#D7E8E4',
  },
  filtrosTitulo: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  btnLimpiarFiltros: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#99D7CC',
  },
  btnLimpiarFiltrosText: { color: '#0F766E', fontSize: 11, fontWeight: '700' },
  filtrosLista: { paddingHorizontal: 0 },
  filtroFila: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF2F1',
  },
  filtroFilaUltima: { borderBottomWidth: 0 },
  filtroFilaLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  filtroFilaOpciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  opcionLista: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  opcionListaSelected: {
    backgroundColor: '#0F766E',
    borderColor: '#0F766E',
  },
  opcionListaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  opcionListaTextSelected: {
    color: '#FFFFFF',
  },
  precioFilaLista: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputPrecioLista: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
    minHeight: 40,
    borderRadius: 8,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  precioSeparador: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  btnLimpiarPrecio: {
    width: 36,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLimpiarPrecioText: { color: '#64748B', fontSize: 16, fontWeight: '700', lineHeight: 18 },
  filtroBloque: { marginBottom: 10 },
  filtroBloqueUltimo: { marginBottom: 0 },
  filtrosLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 4 },
  precioFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputPrecio: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
    minHeight: 40,
    borderRadius: 10,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },

  formTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  cancelText: { fontSize: 12, fontWeight: '600', color: '#EF4444' },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: '#334155', marginBottom: 10 },
  inputError: { borderColor: '#DC2626', borderWidth: 1.5, marginBottom: 4 },
  inputMultilinea: { minHeight: 82, paddingTop: 10 },
  errorText: { color: '#DC2626', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  aviso: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, borderWidth: 1 },
  avisoOk: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  avisoError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  avisoText: { fontSize: 13, fontWeight: '600' },
  avisoTextOk: { color: '#047857' },
  avisoTextError: { color: '#B91C1C' },
  btnPrimary: { backgroundColor: '#0F172A', borderRadius: 8, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  btnWarning: { backgroundColor: '#2563EB' },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  chipsContainer: { maxHeight: 40, marginBottom: 0 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#F1F5F4',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    height: 34,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextSelected: { color: '#FFFFFF' },

  rowWrapper: { justifyContent: 'space-between' },
  itemCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#DCEAE7', borderLeftWidth: 4, elevation: 2 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  itemCode: { fontSize: 11, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  cambiarEstadoButton: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#F0FDFA', marginBottom: 8 },
  cambiarEstadoText: { color: '#0F766E', fontSize: 10, fontWeight: '800' },
  itemName: { fontSize: 17, lineHeight: 23, fontWeight: '800', color: '#16332F', marginBottom: 10 },
  itemLocationBox: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#F0F8F6', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 11 },
  itemLocationIcon: { color: '#0F766E', fontSize: 16, fontWeight: '800' },
  itemLocation: { flex: 1, fontSize: 12, color: '#35635C', fontWeight: '600' },
  itemInfoBox: { backgroundColor: '#F8FAF9', borderRadius: 10, padding: 11, marginBottom: 12, gap: 4 },
  itemDetailLabel: { fontSize: 9, color: '#718985', fontWeight: '800', letterSpacing: 0.8, marginTop: 3 },
  itemPrice: { fontSize: 14, color: '#164E45', fontWeight: '800', marginBottom: 3 },
  itemDetail: { fontSize: 12, color: '#526965', lineHeight: 18 },
  itemActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, borderTopWidth: 1, borderTopColor: '#E8F0EE', paddingTop: 10 },
  btnEdit: { backgroundColor: '#0F766E', paddingHorizontal: 16, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  btnEditText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  btnDelete: { backgroundColor: '#FFF5F4', paddingHorizontal: 14, minHeight: 44, borderRadius: 9, borderWidth: 1, borderColor: '#F5D1CE', alignItems: 'center', justifyContent: 'center' },
  btnDeleteText: { color: '#B5473D', fontSize: 12, fontWeight: '700' },
  confirmacionEliminar: { marginTop: 10, borderWidth: 1.5, borderColor: '#EF9A91', backgroundColor: '#FFF4F2', borderRadius: 12, padding: 14 },
  confirmacionTitulo: { color: '#8E2D25', fontSize: 14, fontWeight: '800' },
  confirmacionTexto: { color: '#713A35', fontSize: 12, lineHeight: 18, marginTop: 5 },
  confirmacionAcciones: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  btnCancelarEliminar: { minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  btnCancelarEliminarTexto: { color: '#334155', fontSize: 12, fontWeight: '700' },
  btnConfirmarEliminar: { minHeight: 44, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#B91C1C', alignItems: 'center', justifyContent: 'center' },
  btnConfirmarEliminarTexto: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  itemCardSelected: { borderColor: '#F59E0B', borderWidth: 2 },
  btnSelect: { paddingHorizontal: 12, minHeight: 44, borderRadius: 9, borderWidth: 1, borderColor: '#0F766E', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  btnSelectActive: { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
  btnSelectText: { color: '#0F766E', fontSize: 12, fontWeight: '700' },
  btnSelectTextActive: { color: '#92400E' },
  shakeCard: { padding: 14, marginBottom: 14, borderRadius: 12, borderWidth: 1.5, borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  shakeLabel: { color: '#92400E', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  shakeName: { color: '#78350F', fontSize: 15, fontWeight: '800', marginTop: 3 },
  shakeHint: { color: '#78350F', fontSize: 12, lineHeight: 18, marginTop: 5 },
  shakeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  btnShake: { minHeight: 44, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#B45309', alignItems: 'center', justifyContent: 'center' },
  btnShakeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  vaciarCard: { padding: 14, marginBottom: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  vaciarFila: { marginTop: 10, gap: 8 },
  vaciarAyuda: { color: '#64748B', fontSize: 11, lineHeight: 16 },
  btnVaciar: { minHeight: 44, alignSelf: 'flex-start', paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: '#B45309', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  btnVaciarText: { color: '#B45309', fontSize: 12, fontWeight: '700' },

  emptyContainer: { alignItems: 'center', marginTop: 40, width: '100%', paddingHorizontal: 24, gap: 8 },
  emptyIcon: { fontSize: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  emptyText: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  emptyButton: { marginTop: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 9, backgroundColor: '#0F766E' },
  emptyButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
