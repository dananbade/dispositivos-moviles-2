# Gestión e Inventario de Equipos de Cómputo

Aplicación para registrar, consultar y hacer seguimiento a equipos de cómputo y sus mantenimientos. Está hecha con React Native y Expo, guarda los datos en el dispositivo y no necesita servidor propio.

## Funcionalidades

- Inicio de sesión local con tres roles: administrador, técnico y consulta.
- Registro, edición y eliminación de equipos, con papelera para restaurarlos.
- Búsqueda, filtros por estado, ubicación y precio, y ordenamiento.
- Detalle de cada equipo con código QR, cambio de estado e historial de mantenimientos.
- Dashboard con equipos por estado y valor por ubicación.
- Asistente de inventario con reglas locales para consultas y registro por texto o voz.
- Confirmación al agitar el celular para eliminar un equipo seleccionado o vaciar el formulario.
- 300 equipos de ejemplo que se cargan en el primer inicio.

## Requisitos de ejecución

| Requisito | Versión |
|---|---|
| Node.js | 22.13 o superior de la línea 22, 24.3 o superior de la línea 24, o 26 en adelante |
| npm | Incluido con Node.js |
| Git | Para clonar el repositorio |
| Navegador | Chrome u otro navegador moderno (la voz requiere reconocimiento de voz, como el de Chrome) |
| Celular (opcional) | Expo Go compatible con Expo SDK 58, en la misma red Wi-Fi del computador |

Versiones principales del proyecto: Expo 58, React Native 0.88.1 y React 19.3.0.

## Gestor de paquetes

**npm**. Las versiones exactas están fijadas en `package-lock.json`.

## Instalación

```bash
git clone https://github.com/dananbade/dispositivos-moviles-2.git
cd dispositivos-moviles-2
npm ci
```

`npm ci` instala exactamente las versiones de `package-lock.json`. No es necesario crear un archivo `.env` ni configurar claves.

## Cómo iniciar

```bash
npx expo start
```

Cuando el servidor esté listo:

- **Web:** presiona `w` en la terminal.
- **Celular:** escanea el código QR con Expo Go (Android) o con la cámara (iPhone).

Si el celular no logra conectarse por la red local, prueba:

```bash
npx expo start --tunnel
```

Para reiniciar limpiando la caché:

```bash
npx expo start --clear
```

## Plataforma probada

| Plataforma | Entorno | Qué se comprobó |
|---|---|---|
| Web | Chromium en Linux, Node.js 22.23.5 (26 de noviembre de 2026) | Instalación con `npm ci`, arranque, inicio de sesión con los tres roles, dashboard y consultas del asistente |

La ejecución en Android e iOS con Expo Go no se verificó en esta revisión.

## Datos ficticios de acceso

Son usuarios de demostración, no cuentas reales.

| Usuario | Contraseña | Rol | Permisos previstos |
|---|---|---|---|
| `admin` | `admin123` | Administrador | Ver, crear, editar y eliminar |
| `tecnico` | `tecnico123` | Técnico | Ver, crear, editar y eliminar |
| `consulta` | `consulta123` | Consulta | Solo lectura |

## Limitaciones conocidas

### Seguridad y datos

- La autenticación es solo de demostración: usuarios y contraseñas están escritos en `src/components/auth.js`.
- El rol **consulta** puede mover un equipo a la papelera usando "Seleccionar" y "Simular agitar", aunque no debería tener permiso para eliminar.
- Los datos se guardan localmente (`localStorage` en web y AsyncStorage en celular). No se sincronizan entre dispositivos ni tienen copia de seguridad.
- Borrar los datos del navegador o de la aplicación elimina los cambios.
- Los precios de los equipos de ejemplo son estimados, no valores de compra.

### Asistente de inventario

- Funciona con reglas locales; no usa un modelo de inteligencia artificial externo.
- "¿Cuál es el precio registrado?" se interpreta por error como una orden de registro.
- "¿Cuántos portátiles hay?" responde 0 porque los equipos están nombrados como "Laptop".
- "¿Cuántos hay en almacén?" responde 0 porque compara con el nombre exacto de la ubicación ("Almacén 2").
- La entrada por voz solo está disponible en la versión web.

### Funciones incompletas

- La exportación a CSV, Excel y PDF y el análisis de CSV tienen código en `src/services/`, pero no hay botones en la interfaz para usarlos.
- No hay campos para ingresar responsable, número de serie, fecha de compra ni próximo mantenimiento. Por eso no se pueden programar recordatorios desde la aplicación.
- El código QR se muestra, pero la aplicación no incluye un lector para escanearlo.
- La detección de agitado no funciona en web; allí se usa el botón de simulación.
- El aviso de eliminación al agitar dice que la acción no se puede deshacer, pero el equipo se puede restaurar desde la papelera.

### Web y PWA

- El proyecto incluye `manifest.json` y un *service worker*, pero la instalación como PWA y el uso sin conexión no se verificaron.

## Estructura del proyecto

```text
App.js                  Componente raíz
index.js                Punto de entrada
public/                 HTML, manifest y service worker (web)
assets/                 Íconos e imágenes
src/
  components/           Login, dashboard, detalle, asistente y autenticación
  data/                 Equipos de ejemplo
  screens/              Pantallas principales
  services/             Almacenamiento, notificaciones, CSV y exportaciones
```
