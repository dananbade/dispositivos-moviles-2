import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { obtenerSesion, logout } from '../components/auth';
import LoginScreen from '../components/LoginScreen';
import PantallaInventario from './PantallaInventario';

/**
 * Punto de entrada: login → inventario según el rol.
 * Usa este componente como pantalla raíz (App / index).
 */
export default function AppInventario() {
  const [listo, setListo] = useState(false);
  const [sesion, setSesion] = useState(null);

  useEffect(() => {
    let activo = true;
    (async () => {
      const s = await obtenerSesion();
      if (activo) {
        setSesion(s);
        setListo(true);
      }
    })();
    return () => {
      activo = false;
    };
  }, []);

  async function manejarLogout() {
    await logout();
    setSesion(null);
  }

  if (!listo) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#0F766E" />
        <Text style={styles.loadingText}>Cargando…</Text>
      </View>
    );
  }

  if (!sesion) {
    return <LoginScreen onLoginExitoso={setSesion} />;
  }

  return (
    <PantallaInventario
      sesion={sesion}
      onCerrarSesion={manejarLogout}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F7F6',
    gap: 12,
  },
  loadingText: { color: '#64748B', fontSize: 14, fontWeight: '600' },
});
