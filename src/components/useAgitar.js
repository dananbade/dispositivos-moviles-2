import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { Accelerometer } from 'expo-sensors';


export function magnitud({ x = 0, y = 0, z = 0 }) {
  return Math.sqrt(x * x + y * y + z * z);
}

export function useAgitar(onAgitar, { activo = true, umbral = 1.8, lecturasMinimas = 3, ventanaMs = 800, enfriamientoMs = 1500, intervaloMs = 100 } = {}) {
  const callbackRef = useRef(onAgitar);

  useEffect(() => {
    callbackRef.current = onAgitar;
  }, [onAgitar]);

  useEffect(() => {
    if (!activo || Platform.OS === 'web') return undefined;

    let suscripcion = null;
    let cancelado = false;
    let picos = [];
    let ultimoDisparo = 0;

    const iniciar = async () => {
      try {
        if (!(await Accelerometer.isAvailableAsync()) || cancelado) return;
        Accelerometer.setUpdateInterval(intervaloMs);
        suscripcion = Accelerometer.addListener((lectura) => {
          const ahora = Date.now();
          if (magnitud(lectura) > umbral) picos.push(ahora);
          picos = picos.filter((t) => ahora - t <= ventanaMs);
          if (picos.length >= lecturasMinimas && ahora - ultimoDisparo > enfriamientoMs) {
            ultimoDisparo = ahora;
            picos = [];
            callbackRef.current?.();
          }
        });
      } catch (error) {
        console.warn('[useAgitar] No se pudo iniciar el acelerómetro:', error);
      }
    };
    iniciar();

    return () => {
      cancelado = true;
      suscripcion?.remove();
    };
  }, [activo, umbral, lecturasMinimas, ventanaMs, enfriamientoMs, intervaloMs]);
}
