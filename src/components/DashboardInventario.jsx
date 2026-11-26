import React, { useMemo, useState } from 'react';
import { Platform, Text, View, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

const COLORES_ESTADO = ['#0F766E', '#D97706', '#B91C1C', '#64748B'];
const ESTADOS = ['Operativo', 'En reparación', 'Dado de baja', 'Sin estado'];

function dinero(valor) {
  return '$' + Math.round(Number(valor) || 0).toLocaleString('es-CO') + ' COP';
}

function DonutEstados({ cantidades, total }) {
  const radio = 43;
  const circunferencia = 2 * Math.PI * radio;
  const segmentos = ESTADOS.map((estado, indice) => {
    const cantidad = cantidades[estado] || 0;
    const longitud = total ? (cantidad / total) * circunferencia : 0;
    const desplazamiento = ESTADOS.slice(0, indice).reduce((acumulado, previo) => acumulado + ((cantidades[previo] || 0) / (total || 1)) * circunferencia, 0);
    return { estado, cantidad, color: COLORES_ESTADO[indice], longitud, desplazamiento };
  });
  const paradas = segmentos.map((segmento, indice) => {
    const inicio = total ? segmentos.slice(0, indice).reduce((sum, previo) => sum + previo.cantidad, 0) / total * 100 : 0;
    const fin = total ? inicio + (segmento.cantidad / total) * 100 : 0;
    return `${segmento.color} ${inicio}% ${fin}%`;
  });
  const estiloWeb = { backgroundImage: `conic-gradient(${paradas.join(', ')})` };
  return (
    <View style={styles.donutContenedor}>
      <View style={styles.donutGrafica}>
        {Platform.OS === 'web' ? (
          <View style={[styles.donutWeb, estiloWeb]}><View style={styles.donutHueco} /></View>
        ) : (
          <Svg width={124} height={124} viewBox="0 0 124 124">
            <Circle cx="62" cy="62" r={radio} fill="none" stroke="#E2E8F0" strokeWidth="17" />
            {segmentos.filter((s) => s.longitud > 0).map((s) => (
              <Circle key={s.estado} cx="62" cy="62" r={radio} fill="none" stroke={s.color} strokeWidth="17"
                strokeDasharray={`${s.longitud} ${circunferencia - s.longitud}`} strokeDashoffset={-s.desplazamiento}
                rotation="-90" origin="62, 62" />
            ))}
          </Svg>
        )}
        <View style={styles.donutCentro}><Text style={styles.donutTotal}>{total}</Text><Text style={styles.donutTotalLabel}>equipos</Text></View>
      </View>
      <View style={styles.leyenda}>
        {segmentos.map((s) => (
          <View key={s.estado} style={styles.leyendaFila}>
            <View style={[styles.leyendaPunto, { backgroundColor: s.color }]} />
            <Text style={styles.leyendaTexto} numberOfLines={1}>{s.estado}</Text>
            <Text style={styles.leyendaValor}>{s.cantidad}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function BarraValor({ etiqueta, valor, maximo }) {
  const porcentaje = maximo > 0 ? Math.max(2, (valor / maximo) * 100) : 0;
  return (
    <View style={styles.barRow}>
      <Text style={styles.barLabel} numberOfLines={1}>{etiqueta}</Text>
      <View style={styles.barTrack}><View style={[styles.barFill, { width: `${porcentaje}%` }]} /></View>
      <Text style={styles.barValue} numberOfLines={1}>{dinero(valor)}</Text>
    </View>
  );
}

export default function DashboardInventario({ equipos = [] }) {
  const [ubicacion, setUbicacion] = useState('Todas');
  const ubicaciones = useMemo(() => ['Todas', ...new Set(equipos.map((e) => e.ubicacion || 'Sin ubicación'))], [equipos]);

  const filtrados = useMemo(() => equipos.filter((equipo) => {
    const coincideUbicacion = ubicacion === 'Todas' || (equipo.ubicacion || 'Sin ubicación') === ubicacion;
    return coincideUbicacion;
  }), [equipos, ubicacion]);

  const resumen = useMemo(() => {
    const porEstado = Object.fromEntries(ESTADOS.map((estado) => [estado, 0]));
    const valorUbicacion = {};
    let valorOriginal = 0;
    filtrados.forEach((equipo) => {
      porEstado[ESTADOS.includes(equipo.estado) ? equipo.estado : 'Sin estado'] += 1;
      const ubi = equipo.ubicacion || 'Sin ubicación';
      const precio = Number(equipo.precio) || 0;
      valorUbicacion[ubi] = (valorUbicacion[ubi] || 0) + precio;
      valorOriginal += precio;
    });
    const ubicacionesValor = Object.entries(valorUbicacion).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      total: filtrados.length, porEstado, valorOriginal,
      ubicacionesValor, maxValorUbicacion: Math.max(0, ...ubicacionesValor.map(([, v]) => v)),
    };
  }, [filtrados]);

  return (
    <View style={styles.contenedor}>
      <Text style={styles.titulo}>Resumen del inventario</Text>
      <View style={styles.filtros}>
        <Text style={styles.filtroLabel}>Ubicación</Text>
        <View style={styles.filtroOpciones}>
          {ubicaciones.map((opcion) => (
            <Pressable key={opcion} onPress={() => setUbicacion(opcion)} style={[styles.opcionLista, ubicacion === opcion && styles.opcionListaSelected]} accessibilityRole="button">
              <Text style={[styles.opcionListaTexto, ubicacion === opcion && styles.opcionListaTextoSelected]} numberOfLines={1}>{opcion}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <>
        <View style={styles.tarjetas}>
          <View style={styles.tarjeta}><Text style={styles.tarjetaLabel}>Equipos</Text><Text style={styles.tarjetaValor}>{resumen.total}</Text></View>
          <View style={styles.tarjeta}><Text style={styles.tarjetaLabel}>Valor registrado</Text><Text style={styles.tarjetaValorPequeno}>{dinero(resumen.valorOriginal)}</Text></View>
        </View>

        <View style={styles.seccion}><Text style={styles.seccionTitulo}>Estado de los equipos</Text><DonutEstados cantidades={resumen.porEstado} total={resumen.total} /></View>
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Valor por ubicación</Text>
          <Text style={styles.nota}>Basado en el precio registrado · principales 8 ubicaciones</Text>
          {resumen.ubicacionesValor.length ? resumen.ubicacionesValor.map(([nombre, valor]) => <BarraValor key={nombre} etiqueta={nombre} valor={valor} maximo={resumen.maxValorUbicacion} />) : <Text style={styles.vacio}>Sin datos para mostrar.</Text>}
        </View>
      </>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 14, marginBottom: 12, padding: 14, gap: 12 },
  titulo: { color: '#0F172A', fontSize: 18, fontWeight: '800' },
  filtros: { backgroundColor: '#F8FAFC', borderRadius: 11, padding: 12, gap: 8 },
  filtroLabel: { color: '#64748B', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 2 },
  filtroOpciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcionLista: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  opcionListaSelected: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  opcionListaTexto: { fontSize: 12, fontWeight: '600', color: '#475569' },
  opcionListaTextoSelected: { color: '#FFFFFF' },
  tarjetas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tarjeta: { flexGrow: 1, flexBasis: '30%', minWidth: 100, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#CCFBF1', borderRadius: 10, padding: 11, gap: 4 },
  tarjetaLabel: { color: '#475569', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' }, tarjetaValor: { color: '#0F172A', fontSize: 22, fontWeight: '800' }, tarjetaValorPequeno: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  nota: { color: '#64748B', fontSize: 10 }, seccion: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12, gap: 8 },
  seccionTitulo: { color: '#334155', fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  donutContenedor: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 16, paddingVertical: 5 },
  donutGrafica: { width: 124, height: 124, alignItems: 'center', justifyContent: 'center' }, donutCentro: { position: 'absolute', alignItems: 'center' }, donutTotal: { color: '#0F172A', fontSize: 21, fontWeight: '800' }, donutTotalLabel: { color: '#64748B', fontSize: 10 },
  donutWeb: { width: 124, height: 124, borderRadius: 62, alignItems: 'center', justifyContent: 'center' }, donutHueco: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#FFFFFF' },
  leyenda: { flex: 1, minWidth: 140, gap: 7 }, leyendaFila: { flexDirection: 'row', alignItems: 'center', gap: 7 }, leyendaPunto: { width: 9, height: 9, borderRadius: 5 }, leyendaTexto: { flex: 1, color: '#475569', fontSize: 11 }, leyendaValor: { color: '#0F172A', fontWeight: '800', fontSize: 11 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, barLabel: { width: 95, color: '#475569', fontSize: 10 }, barTrack: { flex: 1, height: 13, borderRadius: 7, overflow: 'hidden', backgroundColor: '#E2E8F0' }, barFill: { height: '100%', backgroundColor: '#2563EB', borderRadius: 7 }, barValue: { width: 82, textAlign: 'right', color: '#334155', fontSize: 9, fontWeight: '700' }, vacio: { color: '#64748B', fontSize: 11, fontStyle: 'italic' },
});
