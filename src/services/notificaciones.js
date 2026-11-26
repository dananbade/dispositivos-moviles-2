import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function programarAlertaMantenimiento(equipo) {
  if (Platform.OS === 'web') return { ok: false, mensaje: 'Las notificaciones locales están disponibles en iOS y Android.' };

  const pendientes = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(pendientes
    .filter((solicitud) => solicitud.content.data?.equipoId === String(equipo.id))
    .map((solicitud) => Notifications.cancelScheduledNotificationAsync(solicitud.identifier)));

  if (!equipo.proximoMantenimiento) return { ok: true };
  const fecha = new Date(`${equipo.proximoMantenimiento}T09:00:00`);
  if (!Number.isFinite(fecha.getTime()) || fecha.getTime() <= Date.now()) {
    return { ok: false, mensaje: 'La fecha de mantenimiento debe ser futura.' };
  }

  const permisoActual = await Notifications.getPermissionsAsync();
  const permiso = permisoActual.granted ? permisoActual : await Notifications.requestPermissionsAsync();
  if (!permiso.granted) return { ok: false, mensaje: 'Permite notificaciones para recibir el recordatorio.' };

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('mantenimiento', {
      name: 'Mantenimiento de equipos',
      importance: AndroidImportance.DEFAULT,
    });
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Mantenimiento preventivo',
      body: `${equipo.nombre} (${equipo.codigo}) tiene mantenimiento programado para hoy.`,
      data: { equipoId: String(equipo.id), tag: 'mantenimiento-equipo' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fecha,
      ...(Platform.OS === 'android' ? { channelId: 'mantenimiento' } : {}),
    },
  });
  return { ok: true };
}
