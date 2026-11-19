import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { PantallaInventario } from './src/screens/PantallaInventario';

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

function MainApp() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8F9FA" />
      <View style={styles.contenido}>
        <Text style={styles.titulo}>Inventario de Equipos</Text>

        <View style={styles.pantallaContenedor}>
          <PantallaInventario />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  contenido: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  titulo: { fontSize: 22, fontWeight: '800', color: '#212529', marginBottom: 16 },
  pantallaContenedor: { flex: 1 },
});