// components/ModalDetalleEquipo.jsx
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet, Platform, TextInput } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

function dinero(valor) {
  if (valor == null || valor === '') return 'Sin registrar';
  return '$' + Number(valor).toLocaleString('es-CO') + ' COP';
}

function esFechaValida(fecha) {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!coincidencia) return false;
  const [, anio, mes, dia] = coincidencia.map(Number);
  const fechaUTC = new Date(Date.UTC(anio, mes - 1, dia));
  return fechaUTC.getUTCFullYear() === anio
    && fechaUTC.getUTCMonth() === mes - 1
    && fechaUTC.getUTCDate() === dia;
}

function mantenimientoVacio() {
  return { fecha: new Date().toISOString().slice(0, 10), tipo: '', tecnico: '', costo: '', observaciones: '' };
}

export default function ModalDetalleEquipo({ visible, equipo, onCerrar, onEditar, onEliminar, onSeleccionar, onCambiarEstado, onAgregarMantenimiento, puedeEditar = true, puedeEliminar = true }) {
  const [formMantenimiento, setFormMantenimiento] = useState({ equipoId: null, valores: mantenimientoVacio() });
  const [guardandoMantenimiento, setGuardandoMantenimiento] = useState(false);
  const [errorForm, setErrorForm] = useState({ equipoId: null, mensaje: '' });
  const idEquipoActual = equipo?.id == null ? null : String(equipo.id);
  const mantenimiento = formMantenimiento.equipoId === idEquipoActual ? formMantenimiento.valores : mantenimientoVacio();
  const errorMantenimiento = errorForm.equipoId === idEquipoActual ? errorForm.mensaje : '';

  function actualizarMantenimiento(cambios) {
    setFormMantenimiento((actual) => ({
      equipoId: idEquipoActual,
      valores: { ...(actual.equipoId === idEquipoActual ? actual.valores : mantenimientoVacio()), ...cambios },
    }));
  }

  function establecerErrorMantenimiento(mensaje) {
    setErrorForm({ equipoId: idEquipoActual, mensaje });
  }

  const historialOrdenado = useMemo(() => (
    [...(equipo?.mantenimientos || [])].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
  ), [equipo?.mantenimientos]);
  const costoAcumulado = useMemo(() => historialOrdenado.reduce((total, entrada) => total + (Number(entrada.costo) || 0), 0), [historialOrdenado]);

  async function guardarMantenimiento() {
    if (!equipo?.id) return;
    if (!mantenimiento.tipo.trim() || !mantenimiento.tecnico.trim()) {
      establecerErrorMantenimiento('Completa el tipo de mantenimiento y el técnico responsable.');
      return;
    }
    if (!esFechaValida(mantenimiento.fecha)) {
      establecerErrorMantenimiento('Ingresa una fecha válida con formato AAAA-MM-DD.');
      return;
    }

    // El costo se registra en pesos enteros; se permiten separadores visuales al escribirlo.
    const costoTexto = mantenimiento.costo.replace(/\D/g, '');
    const costo = mantenimiento.costo.trim() ? Number(costoTexto) : null;
    if (mantenimiento.costo.trim() && (!costoTexto || !Number.isFinite(costo))) {
      establecerErrorMantenimiento('El costo debe contener un valor numérico en pesos.');
      return;
    }
    setGuardandoMantenimiento(true);
    establecerErrorMantenimiento('');
    try {
      const resultado = await onAgregarMantenimiento?.(equipo.id, {
        equipoId: String(equipo.id),
        fecha: mantenimiento.fecha,
        tipo: mantenimiento.tipo.trim(),
        tecnico: mantenimiento.tecnico.trim(),
        costo,
        observaciones: mantenimiento.observaciones.trim(),
        id: `${equipo.id}-${Date.now()}`,
      });
      if (resultado?.ok) {
        actualizarMantenimiento({ tipo: '', tecnico: '', costo: '', observaciones: '' });
      } else {
        establecerErrorMantenimiento(resultado?.mensaje || 'No se pudo guardar el mantenimiento.');
      }
    } catch (_) {
      establecerErrorMantenimiento('Ocurrió un error al guardar el mantenimiento.');
    } finally {
      setGuardandoMantenimiento(false);
    }
  }

  if (!equipo) return null;

  const colorEstado =
    equipo.estado === 'Operativo' ? '#059669' :
    equipo.estado === 'En reparación' ? '#D97706' : '#DC2626';
  const bgBadge =
    equipo.estado === 'Operativo' ? '#ECFDF5' :
    equipo.estado === 'En reparación' ? '#FFFBEB' : '#FEF2F2';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCerrar}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.codigo}>{equipo.codigo}</Text>
            <Pressable onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar detalle" hitSlop={10}>
              <Text style={styles.cerrar}>×</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ gap: 12 }}>
            <Text style={styles.nombre}>{equipo.nombre}</Text>

            <View style={styles.qrBloque}>
              <QRCode value={String(equipo.codigo)} size={136} />
              <Text style={styles.qrTexto}>Código QR · {equipo.codigo}</Text>
            </View>

            <View style={[styles.badge, { backgroundColor: bgBadge }]}>
              <Text style={[styles.badgeText, { color: colorEstado }]}>{equipo.estado}</Text>
            </View>
            {puedeEditar ? (
              <View style={styles.estados}>
                {['Operativo', 'En reparación', 'Dado de baja'].map((estado) => (
                  <Pressable key={estado} style={[styles.estadoBoton, equipo.estado === estado && styles.estadoActivo]} onPress={() => onCambiarEstado?.(equipo.id, estado)} accessibilityRole="button">
                    <Text style={[styles.estadoTexto, equipo.estado === estado && styles.estadoTextoActivo]}>{estado}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <View style={styles.bloque}>
              <Text style={styles.label}>Ubicación</Text>
              <Text style={styles.valor}>{equipo.ubicacion || 'Sin registrar'}</Text>
            </View>

            <View style={styles.bloque}>
              <Text style={styles.label}>
                {equipo.precioTipo === 'estimado' ? 'Precio estimado' : 'Precio registrado'}
              </Text>
              <Text style={styles.valor}>{dinero(equipo.precio)}</Text>
            </View>

            <View style={styles.bloque}>
              <Text style={styles.label}>Características</Text>
              <Text style={styles.valor}>{equipo.caracteristicas?.trim() || 'Por confirmar'}</Text>
            </View>

            {equipo.responsable ? (
              <View style={styles.bloque}>
                <Text style={styles.label}>Responsable</Text>
                <Text style={styles.valor}>{equipo.responsable}</Text>
              </View>
            ) : null}

            {equipo.serie || equipo.numeroSerie ? (
              <View style={styles.bloque}>
                <Text style={styles.label}>Número de serie</Text>
                <Text style={styles.valor}>{equipo.serie || equipo.numeroSerie}</Text>
              </View>
            ) : null}

            <View style={styles.bloque}>
              <Text style={styles.label}>Fecha de compra</Text>
              <Text style={styles.valor}>{equipo.fechaCompra || 'Sin registrar'}</Text>
            </View>
            <View style={styles.bloque}>
              <Text style={styles.label}>Próximo mantenimiento</Text>
              <Text style={styles.valor}>{equipo.proximoMantenimiento || 'Sin programar'}</Text>
            </View>

            <View style={styles.historial}>
              <Text style={styles.historialTitulo}>Historial de mantenimiento</Text>
              {historialOrdenado.length ? (
                <>
                  <Text style={styles.resumenHistorial}>
                    {historialOrdenado.length} {historialOrdenado.length === 1 ? 'intervención' : 'intervenciones'} · Gasto acumulado: {dinero(costoAcumulado)}
                  </Text>
                  {historialOrdenado.map((entrada, indice) => (
                    <View key={entrada.id || `${entrada.fecha}-${entrada.tipo}-${indice}`} style={styles.entradaHistorial}>
                      <Text style={styles.historialTipo}>{entrada.tipo || 'Mantenimiento'} · {entrada.fecha || 'Fecha sin registrar'}</Text>
                      <Text style={styles.historialDato}>Técnico: {entrada.tecnico || 'Sin registrar'}</Text>
                      <Text style={styles.historialDato}>Costo: {dinero(entrada.costo)}</Text>
                      <Text style={styles.historialDato}>
                        Trabajo realizado: {entrada.observaciones?.trim() || 'Sin observaciones'}
                      </Text>
                    </View>
                  ))}
                </>
              ) : (
                <Text style={styles.historialDato}>Este equipo todavía no tiene intervenciones registradas.</Text>
              )}
            </View>

            {puedeEditar ? (
              <View style={styles.formMantenimiento}>
                <Text style={styles.historialTitulo}>Registrar mantenimiento</Text>
                <TextInput style={styles.input} value={mantenimiento.fecha} onChangeText={(fecha) => actualizarMantenimiento({ fecha })} placeholder="Fecha (AAAA-MM-DD)" accessibilityLabel="Fecha de mantenimiento" />
                <TextInput style={styles.input} value={mantenimiento.tipo} onChangeText={(tipo) => actualizarMantenimiento({ tipo })} placeholder="Tipo (preventivo, correctivo...)" accessibilityLabel="Tipo de mantenimiento" />
                <TextInput style={styles.input} value={mantenimiento.tecnico} onChangeText={(tecnico) => actualizarMantenimiento({ tecnico })} placeholder="Técnico responsable" accessibilityLabel="Técnico responsable" />
                <TextInput style={styles.input} value={mantenimiento.costo} onChangeText={(costo) => actualizarMantenimiento({ costo: costo.replace(/[^0-9.,]/g, '') })} placeholder="Costo en pesos COP (opcional)" keyboardType="decimal-pad" accessibilityLabel="Costo del mantenimiento en pesos" />
                <TextInput style={[styles.input, styles.observaciones]} value={mantenimiento.observaciones} onChangeText={(observaciones) => actualizarMantenimiento({ observaciones })} placeholder="Trabajo realizado, repuestos cambiados y resultado" multiline accessibilityLabel="Trabajo realizado y observaciones del mantenimiento" />
                {errorMantenimiento ? <Text style={styles.errorMantenimiento}>{errorMantenimiento}</Text> : null}
                <Pressable style={[styles.btnGuardarMantenimiento, guardandoMantenimiento && styles.btnGuardarMantenimientoOcupado]} onPress={guardarMantenimiento} disabled={guardandoMantenimiento} accessibilityRole="button">
                  <Text style={styles.btnGuardarTexto}>{guardandoMantenimiento ? 'Guardando…' : 'Guardar mantenimiento'}</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.acciones}>
            {onSeleccionar ? <Pressable
              style={[styles.btn, styles.btnSecundario]}
              onPress={() => onSeleccionar?.(equipo)}
              accessibilityRole="button"
            >
              <Text style={styles.btnSecundarioText}>Seleccionar</Text>
            </Pressable> : null}
            {puedeEditar ? <Pressable
              style={[styles.btn, styles.btnEditar]}
              onPress={() => onEditar?.(equipo)}
              accessibilityRole="button"
            >
              <Text style={styles.btnText}>Editar</Text>
            </Pressable> : null}
            {puedeEliminar ? <Pressable
              style={[styles.btn, styles.btnEliminar]}
              onPress={() => onEliminar?.(equipo)}
              accessibilityRole="button"
            >
              <Text style={styles.btnText}>Eliminar</Text>
            </Pressable> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    maxHeight: Platform.OS === 'web' ? '85%' : '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  codigo: { fontSize: 12, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  cerrar: { fontSize: 26, color: '#475569', lineHeight: 28, paddingHorizontal: 4 },
  body: { padding: 16 },
  nombre: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  qrBloque: { alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  qrTexto: { fontSize: 11, color: '#475569', fontWeight: '700' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  estados: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  estadoBoton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  estadoActivo: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  estadoTexto: { color: '#475569', fontSize: 11, fontWeight: '700' },
  estadoTextoActivo: { color: '#FFFFFF' },
  bloque: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, gap: 4 },
  label: { fontSize: 10, fontWeight: '800', color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.6 },
  valor: { fontSize: 14, color: '#0F172A', lineHeight: 20 },
  historial: { backgroundColor: '#F0FDFA', borderRadius: 10, padding: 12, gap: 8 },
  historialTitulo: { color: '#0F766E', fontSize: 13, fontWeight: '800' },
  resumenHistorial: { color: '#0F766E', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  entradaHistorial: { borderTopWidth: 1, borderTopColor: '#CDE5E0', paddingTop: 8, gap: 3 },
  historialTipo: { fontSize: 13, color: '#16332F', fontWeight: '800' },
  historialDato: { color: '#475569', fontSize: 12, lineHeight: 18 },
  formMantenimiento: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 12, gap: 8 },
  input: { minHeight: 42, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', color: '#0F172A' },
  observaciones: { minHeight: 72, paddingTop: 10, textAlignVertical: 'top' },
  btnGuardarMantenimiento: { minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F766E' },
  btnGuardarMantenimientoOcupado: { opacity: 0.65 },
  errorMantenimiento: { color: '#B91C1C', fontSize: 12, lineHeight: 18 },
  btnGuardarTexto: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  acciones: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  btn: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  btnSecundario: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  btnSecundarioText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  btnEditar: { backgroundColor: '#0F766E' },
  btnEliminar: { backgroundColor: '#B91C1C' },
  btnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
