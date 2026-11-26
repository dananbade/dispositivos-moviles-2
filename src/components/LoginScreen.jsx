import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { login } from './auth';

export default function LoginScreen({ onLoginExitoso }) {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function manejarLogin() {
    if (cargando) return;
    setError('');
    setCargando(true);
    try {
      const resultado = await login(usuario, password);
      if (!resultado.ok) {
        setError(resultado.mensaje || 'No se pudo iniciar sesión.');
        return;
      }
      onLoginExitoso?.(resultado.sesion);
    } catch (_) {
      setError('Ocurrió un error inesperado. Intenta de nuevo.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.brandRow}>
            <View style={styles.logoBox}>
              <View style={styles.logoLineLarge} />
              <View style={styles.logoLineMedium} />
              <View style={styles.logoLineSmall} />
            </View>
            <View>
              <Text style={styles.brandName}>INVENTARIO</Text>
              <Text style={styles.brandCaption}>CONTROL DE ACTIVOS</Text>
            </View>
          </View>

          <View style={styles.heading}>
            <Text style={styles.eyebrow}>ACCESO A LA PLATAFORMA</Text>
            <Text style={styles.titulo}>Bienvenido</Text>
            <Text style={styles.subtitulo}>Ingresa tus credenciales para continuar.</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Usuario</Text>
            <TextInput
              testID="login-usuario"
              style={styles.input}
              value={usuario}
              onChangeText={setUsuario}
              placeholder="Ingresa tu usuario"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!cargando}
              returnKeyType="next"
              accessibilityLabel="Usuario"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Contraseña</Text>
            <TextInput
              testID="login-password"
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Ingresa tu contraseña"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              editable={!cargando}
              returnKeyType="go"
              onSubmitEditing={manejarLogin}
              accessibilityLabel="Contraseña"
            />
          </View>

          {error ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <Text style={styles.errorTitle}>No fue posible iniciar sesión</Text>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            testID="login-enviar"
            style={({ pressed }) => [styles.btnPrimary, pressed && styles.pressed, cargando && styles.btnDisabled]}
            onPress={manejarLogin}
            disabled={cargando}
            accessibilityRole="button"
            accessibilityLabel="Iniciar sesión"
          >
            {cargando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.btnPrimaryText}>Iniciar sesión</Text>
            )}
          </Pressable>

          <View style={styles.securityNote}>
            <View style={styles.securityDot} />
            <Text style={styles.securityText}>Acceso protegido para personal autorizado</Text>
          </View>
        </View>
        <Text style={styles.footer}>Sistema de gestión de inventario</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F6F7' },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: 30,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8EB',
    shadowColor: '#193B43',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.09,
    shadowRadius: 24,
    elevation: 4,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 34 },
  logoBox: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#0F766E', alignItems: 'center', justifyContent: 'center', gap: 3 },
  logoLineLarge: { width: 21, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
  logoLineMedium: { width: 16, height: 4, borderRadius: 2, backgroundColor: '#C4F1E8' },
  logoLineSmall: { width: 11, height: 4, borderRadius: 2, backgroundColor: '#8BD8C9' },
  brandName: { color: '#123B35', fontSize: 13, fontWeight: '900', letterSpacing: 1.2 },
  brandCaption: { color: '#7A8C91', fontSize: 9, fontWeight: '800', letterSpacing: 1.1, marginTop: 3 },
  heading: { marginBottom: 25 },
  eyebrow: { color: '#0F766E', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 9 },
  titulo: { color: '#142E34', fontSize: 29, fontWeight: '800', letterSpacing: -0.5 },
  subtitulo: { color: '#64777D', fontSize: 14, lineHeight: 20, marginTop: 7 },
  field: { marginBottom: 18 },
  label: { color: '#334B51', fontSize: 12, fontWeight: '700', marginBottom: 8 },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#D6E0E2',
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#142E34',
    backgroundColor: '#FFFFFF',
  },
  errorBox: { backgroundColor: '#FFF5F4', borderWidth: 1, borderColor: '#F2CAC6', borderRadius: 10, padding: 12, marginBottom: 15, gap: 3 },
  errorTitle: { color: '#9F2D24', fontSize: 12, fontWeight: '800' },
  errorText: { color: '#A43D35', fontSize: 12, lineHeight: 18 },
  btnPrimary: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#0F766E', marginTop: 2 },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.2 },
  btnDisabled: { opacity: 0.7 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  securityNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 20 },
  securityDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#0F766E' },
  securityText: { color: '#7A8C91', fontSize: 11 },
  footer: { color: '#85969A', fontSize: 11, marginTop: 20, textAlign: 'center' },
});
