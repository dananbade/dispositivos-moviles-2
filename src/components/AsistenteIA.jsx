import { useState, useRef, useEffect } from 'react';
import {
  Pressable,
  ScrollView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  clasificar,
  normalizar,
  esOrdenRegistro,
  parsearRegistro,
  buscarEnInventario,
  estimarDatosPorNombre,
  detectarConsultaAgregada,
  ejecutarConsultaAgregada,
} from './modeloIA';

let ExpoSpeech = null;
try {
  ExpoSpeech = require('expo-speech');
} catch (_) {
  ExpoSpeech = null;
}

function dinero(valor) {
  return '$' + Number(valor).toLocaleString('es-CO') + ' COP';
}

function hablar(texto) {
  const frase = String(texto || '').trim();
  if (!frase) return;

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(frase);
      utterance.lang = 'es-CO';
      utterance.rate = 1;
      utterance.pitch = 1;
      const voces = window.speechSynthesis.getVoices?.() || [];
      const vozEs = voces.find((v) => (v.lang || '').toLowerCase().startsWith('es'));
      if (vozEs) utterance.voice = vozEs;
      window.speechSynthesis.speak(utterance);
      return;
    } catch (_) {}
  }

  if (ExpoSpeech?.speak) {
    try {
      ExpoSpeech.stop?.();
      ExpoSpeech.speak(frase, { language: 'es-ES', rate: 1.0, pitch: 1.0 });
    } catch (_) {}
  }
}

function responderPrecio(equipo) {
  if (equipo?.precio == null || equipo.precio === '') return 'Este equipo no tiene un precio registrado.';
  if (equipo.precioTipo === 'estimado') {
    return `No hay un precio de compra confirmado. Como referencia, el valor estimado es ${dinero(equipo.precio)}.`;
  }
  return `Sí, tiene un precio registrado de ${dinero(equipo.precio)}.`;
}

function responderDescripcion(equipo) {
  const descripcion = equipo?.caracteristicas?.trim();
  if (!descripcion) return 'Este equipo no tiene una descripción ni características registradas.';
  if (/por confirmar|depende de la configuracion|no especificad/i.test(descripcion)) {
    return `La descripción disponible es orientativa; faltan especificaciones exactas por confirmar: ${descripcion}`;
  }
  return `La descripción del equipo es: ${descripcion}`;
}

function responderDato(equipo, intencion) {
  if (intencion === 'precio') return responderPrecio(equipo);
  if (intencion === 'caracteristicas') return responderDescripcion(equipo);
  if (intencion === 'nombre') return `El nombre del equipo es ${equipo.nombre} (código ${equipo.codigo}).`;
  if (intencion === 'ubicacion') {
    return equipo.ubicacion ? `La ubicación registrada es ${equipo.ubicacion}.` : 'No hay una ubicación registrada para este equipo.';
  }
  if (intencion === 'estado') {
    return equipo.estado ? `El estado registrado es ${equipo.estado.toLowerCase()}.` : 'Este equipo no tiene un estado registrado.';
  }
  if (intencion === 'responsable') {
    return equipo.responsable ? `El responsable registrado es ${equipo.responsable}.` : 'No hay un responsable asignado en el inventario.';
  }
  if (intencion === 'serie') {
    const serie = equipo.serie || equipo.numeroSerie;
    return serie ? `El número de serie registrado es ${serie}.` : 'No hay un número de serie registrado para este equipo.';
  }
  return 'Ese dato no está disponible en el inventario.';
}

function detectarConsultaNegada(pregunta) {
  const texto = normalizar(pregunta);
  const niegaConsulta = /\bno\s+(?:quiero|quisiera|deseo|necesito|me interesa)\b/.test(texto)
    && /\b(saber|consultar|conocer|ver|preguntar|mostrar|diga|digas)\b/.test(texto);
  if (!niegaConsulta) return null;
  const dato = texto.match(/\b(precio|costo|coste|valor|nombre|ubicacion|estado|descripcion|caracteristicas|responsable|serie)\b/);
  return dato?.[1] || 'ese dato';
}

function responderNegacionDeEstado(equipo, pregunta) {
  const texto = normalizar(pregunta);
  const coincidencia = texto.match(/\bno\s+(?:esta|se encuentra)\s+(operativo|operativa|en reparacion|dado de baja)\b/);
  if (!coincidencia) return null;
  const afirmacion = coincidencia[1];
  const estaEnLaCondicion = afirmacion === 'operativo' || afirmacion === 'operativa'
    ? equipo.estado === 'Operativo'
    : afirmacion === 'en reparacion'
      ? equipo.estado === 'En reparación'
      : equipo.estado === 'Dado de baja';
  const condicion = afirmacion === 'operativo' || afirmacion === 'operativa' ? 'operativo' : afirmacion;
  return !estaEnLaCondicion
    ? `Sí: en el inventario figura como ${equipo.estado.toLowerCase()}, así que no está ${condicion}.`
    : `No: en el inventario figura como ${equipo.estado.toLowerCase()}, por eso sí está ${condicion}.`;
}

function resumenPendiente(pendiente) {
  const partes = [];
  if (pendiente.nombre) partes.push(`nombre: ${pendiente.nombre}`);
  if (pendiente.ubicacion) partes.push(`ubicación: ${pendiente.ubicacion}`);
  if (pendiente.precio != null) partes.push(`precio: ${dinero(pendiente.precio)}`);
  return partes.join(', ');
}

function obtenerReconocimientoVoz() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const reconocimiento = new SR();
  reconocimiento.lang = 'es-CO';
  reconocimiento.interimResults = false;
  reconocimiento.maxAlternatives = 1;
  reconocimiento.continuous = false;
  return reconocimiento;
}

function AsistenteIA({ equipos = [], onPrefillForm, onPrepararRegistro, onConfirmarRegistro, onCancelarRegistro }) {
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState('');
  const [indice, setIndice] = useState(0);
  const [busquedaEquipo, setBusquedaEquipo] = useState('');
  const [pendienteRegistro, setPendienteRegistro] = useState(null);
  const [escuchando, setEscuchando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  // Memoria de contexto: equipo recordado aunque cambie el índice
  const [equipoContextoId, setEquipoContextoId] = useState(null);

  const reconocimientoRef = useRef(null);
  const { width } = useWindowDimensions();
  const equipo = equipos[indice % Math.max(equipos.length, 1)];
  const formularioEnFila = width >= 700;
  const consultaEquipo = normalizar(busquedaEquipo);
  const todosLosEquiposCoincidentes = consultaEquipo
    ? buscarEnInventario(equipos, busquedaEquipo)
    : [];
  const equiposCoincidentes = todosLosEquiposCoincidentes.slice(0, 6);
  const vozDisponible = Platform.OS === 'web' && typeof window !== 'undefined'
    && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Equipo activo: si hay contexto lo respetamos; si no, el índice.
  const equipoActivo = (() => {
    if (equipoContextoId != null) {
      const porId = equipos.find((e) => String(e.id) === String(equipoContextoId));
      if (porId) return porId;
    }
    return equipo;
  })();

  useEffect(() => {
    return () => {
      try { reconocimientoRef.current?.stop?.(); } catch (_) {}
    };
  }, []);

  function seleccionarEquipo(item) {
    const nuevoIndice = equipos.findIndex((equipoDisponible) => String(equipoDisponible.id) === String(item.id));
    if (nuevoIndice < 0) return;
    setIndice(nuevoIndice);
    setEquipoContextoId(item.id);
    setBusquedaEquipo('');
    setRespuesta('');
    setPendienteRegistro(null);
  }

  function aplicarPrefill(datos) {
    if (typeof onPrefillForm === 'function') {
      onPrefillForm({
        nombre: datos.nombre || '',
        ubicacion: datos.ubicacion || '',
        precio: datos.precio != null ? String(datos.precio) : '',
        caracteristicas: datos.caracteristicas || '',
      });
    }
  }

  function prepararRegistro(datosOriginales) {
    let datos = datosOriginales;
    if (!datos.caracteristicas && datos.nombre) {
      datos = {
        ...datos,
        caracteristicas: estimarDatosPorNombre(datos.nombre).caracteristicas || '',
      };
    }
    if (typeof onPrepararRegistro === 'function') {
      const resultado = onPrepararRegistro(datos);
      if (resultado?.ok === false) {
        setRespuesta(resultado.mensaje || 'No se pudo preparar el registro.');
        return;
      }
    } else {
      aplicarPrefill(datos);
    }
    setPendienteRegistro({ ...datos, esperando: null });
    const precioTxt = datos.precio != null ? dinero(datos.precio) : 'sin precio';
    setRespuesta(`Revisa el borrador antes de guardarlo:\n• ${datos.nombre}\n• Ubicación: ${datos.ubicacion}\n• Precio: ${precioTxt}`);
  }

  async function confirmarRegistro() {
    if (!pendienteRegistro || pendienteRegistro.esperando === 'ubicacion') return;
    if (typeof onConfirmarRegistro !== 'function') {
      setRespuesta('El borrador está listo. Confirma el registro desde el formulario.');
      return;
    }
    setGuardando(true);
    try {
      const resultado = await onConfirmarRegistro();
      if (!resultado?.ok) {
        setRespuesta(resultado?.mensaje || 'No se pudo guardar el equipo. Revisa los campos e inténtalo de nuevo.');
        return;
      }
      const equipoNombre = resultado.nombre || pendienteRegistro.nombre;
      setPendienteRegistro(null);
      setRespuesta(`Equipo guardado: ${equipoNombre} (${resultado.codigo}).`);
      hablar(`Se agregó ${equipoNombre}, código ${resultado.codigo}, en ${pendienteRegistro.ubicacion}.`);
    } catch (_) {
      setRespuesta('Hubo un error al guardar. Revisa el borrador e inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  function procesarTexto(textoUsuario) {
    const texto = String(textoUsuario || '').trim();
    if (!texto) {
      setRespuesta('Di o escribe una orden. Ej.: «Agrégame un portátil Dell en Bodega de 2.500.000».');
      return;
    }

    if (pendienteRegistro && pendienteRegistro.esperando === 'ubicacion') {
      const posibleUbicacion = texto.replace(/^(en|ubicacion|ubicado en|lugar)\s+/i, '').trim();
      if (!posibleUbicacion || posibleUbicacion.length < 2) {
        setRespuesta('Necesito una ubicación válida. ¿En qué lugar está el equipo?');
        return;
      }
      const datos = {
        ...pendienteRegistro,
        ubicacion: posibleUbicacion.replace(/\b\w/g, (c) => c.toUpperCase()),
        esperando: null,
      };
      prepararRegistro(datos);
      setPregunta('');
      return;
    }

    if (esOrdenRegistro(texto)) {
      if (typeof onPrepararRegistro !== 'function' && typeof onPrefillForm !== 'function') {
        setPendienteRegistro(null);
        setRespuesta('Tu rol puede consultar el inventario, pero no registrar equipos con el asistente.');
        return;
      }
      const parseado = parsearRegistro(texto);
      if (!parseado.nombre) {
        setRespuesta('No identifiqué el nombre. Ej.: «Agrégame un portátil Dell en Bodega de 2.500.000».');
        setPendienteRegistro(null);
        return;
      }
      setEquipoContextoId(null);
      setIndice(0);
      setBusquedaEquipo('');
      if (!parseado.ubicacion) {
        setPendienteRegistro({
          nombre: parseado.nombre,
          ubicacion: '',
          precio: parseado.precio,
          caracteristicas: parseado.caracteristicas || '',
          esperando: 'ubicacion',
        });
        setRespuesta(
          `Entendido: «${parseado.nombre}»${parseado.precio != null ? ` a ${dinero(parseado.precio)}` : ''}.\n¿En qué ubicación? (ej.: Bodega)`,
        );
        setPregunta('');
        return;
      }
      prepararRegistro({
        nombre: parseado.nombre,
        ubicacion: parseado.ubicacion,
        precio: parseado.precio,
        caracteristicas: parseado.caracteristicas || '',
      });
      setPregunta('');
      return;
    }

    if (!equipos.length) {
      setRespuesta('No hay equipos en el inventario.');
      return;
    }

    const datoNegado = detectarConsultaNegada(texto);
    if (datoNegado) {
      setRespuesta(`Entendido: no consultaré ${datoNegado}.`);
      return;
    }

    // --- NUEVO: consultas agregadas ---
    const consultaAgregada = detectarConsultaAgregada(texto);
    if (consultaAgregada) {
      const resultado = ejecutarConsultaAgregada(consultaAgregada, equipos);
      if (resultado) {
        setRespuesta(resultado);
        hablar(resultado);
        return;
      }
    }

   
    const textoNormalizado = normalizar(texto);
    const esConsultaCortaReferencial = /^(y |ahora |tambien |también )?(el|su|la|los|las)?\s*(precio|valor|costo|ubicacion|estado|descripcion|caracteristicas|responsable|serie|nombre|codigo)\b/.test(textoNormalizado)
      || /^(y |ahora )?(cuanto (vale|cuesta)|donde esta|como esta|que es)\b/.test(textoNormalizado);

    const coincidenciasGlobales = buscarEnInventario(equipos, texto);
    // Si hay UNA sola coincidencia fuerte, cambiamos el contexto a ese equipo.
    if (coincidenciasGlobales.length === 1) {
      const encontrado = coincidenciasGlobales[0];
      const idx = equipos.findIndex((e) => String(e.id) === String(encontrado.id));
      if (idx >= 0) setIndice(idx);
      setEquipoContextoId(encontrado.id);
    }

    const equipoParaResponder = esConsultaCortaReferencial ? equipoActivo : (coincidenciasGlobales[0] || equipoActivo);

    const resultado = clasificar(texto);
    const intenciones = resultado.intenciones || (resultado.intencion ? [resultado.intencion] : []);
    const respuestaNegativa = responderNegacionDeEstado(equipoParaResponder, texto);
    if (respuestaNegativa) {
      setRespuesta(respuestaNegativa);
      return;
    }

    if (coincidenciasGlobales.length === 1 && intenciones.length === 0) {
      const encontrado = coincidenciasGlobales[0];
      setEquipoContextoId(encontrado.id);
      setRespuesta(
        `Encontré ${encontrado.nombre} (${encontrado.codigo}) en ${encontrado.ubicacion || 'ubicación no registrada'}, estado: ${encontrado.estado || '—'}. ¿Qué dato quieres?`,
      );
      return;
    }

    if (!intenciones.length) {
      setRespuesta(
        'Puedes decir o escribir:\n• «Agrégame un monitor Samsung en Bodega de 850.000»\n• «¿Cuántos operativos hay?»\n• «¿Cuál es el valor total de la Bodega?»\n• «¿Cuál es el precio?» (con un equipo seleccionado)',
      );
      return;
    }

    if (resultado.ambigua) {
      const opciones = intenciones.map((intencion) => (intencion === 'caracteristicas' ? 'descripción' : intencion)).join(' o ');
      setRespuesta(`¿Quieres consultar ${opciones}?`);
      return;
    }

    const respuestas = intenciones.map((intencion) => responderDato(equipoParaResponder, intencion));
    setRespuesta(
      respuestas.length === 1
        ? respuestas[0]
        : `Sobre ${equipoParaResponder.nombre}:\n${respuestas.join('\n')}`,
    );
  }

  function consultar() {
    procesarTexto(pregunta);
  }

  function detenerVoz() {
    try { reconocimientoRef.current?.stop?.(); } catch (_) {}
    setEscuchando(false);
  }

  function iniciarVoz() {
    if (escuchando) { detenerVoz(); return; }
    if (!vozDisponible) {
      setRespuesta(
        Platform.OS === 'web'
          ? 'Este navegador no soporta reconocimiento de voz. Usa Chrome o escribe la orden.'
          : 'La voz funciona en la versión web (Chrome). En el celular puedes escribir la orden.',
      );
      return;
    }
    const reconocimiento = obtenerReconocimientoVoz();
    if (!reconocimiento) {
      setRespuesta('No se pudo iniciar el micrófono. Escribe la orden.');
      return;
    }
    reconocimientoRef.current = reconocimiento;
    reconocimiento.onstart = () => setEscuchando(true);
    reconocimiento.onend = () => setEscuchando(false);
    reconocimiento.onerror = (evento) => {
      setEscuchando(false);
      const codigo = evento?.error || '';
      if (codigo === 'not-allowed' || codigo === 'service-not-allowed') {
        setRespuesta('Permiso de micrófono denegado. Actívalo en el navegador o escribe la orden.');
      } else if (codigo === 'no-speech') {
        setRespuesta('No escuché nada. Pulsa el micrófono e inténtalo de nuevo.');
      } else {
        setRespuesta('No pude reconocer la voz. Escribe la orden.');
      }
    };
    reconocimiento.onresult = (evento) => {
      const dicho = evento?.results?.[0]?.[0]?.transcript || '';
      if (!dicho.trim()) { setRespuesta('No entendí. Intenta de nuevo.'); return; }
      setPregunta(dicho.trim());
      procesarTexto(dicho.trim());
    };
    try {
      reconocimiento.start();
      setRespuesta('Escuchando… di la orden.');
    } catch (_) {
      setEscuchando(false);
      setRespuesta('No se pudo abrir el micrófono. Escribe la orden.');
    }
  }

  function seleccionarSiguiente() {
    setIndice((valorActual) => valorActual + 1);
    setEquipoContextoId(null);
    setRespuesta('');
    setPendienteRegistro(null);
  }

  function cancelarPendiente() {
    setPendienteRegistro(null);
    onCancelarRegistro?.(pendienteRegistro?.esperando !== 'ubicacion');
    setRespuesta('Registro cancelado.');
  }

  return (
    <ScrollView
      testID="asistente-ia"
      style={[styles.pantalla, Platform.OS === 'web' && styles.pantallaWeb]}
      contentContainerStyle={styles.contenido}
      nestedScrollEnabled
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.encabezado}>
        <Text style={styles.titulo} accessibilityRole="header">¿Qué necesitas?</Text>
        <Text style={styles.introduccion}>
          Habla o escribe. Ejemplos: «Agrégame un portátil Dell en Bodega de 2.500.000»,
          «¿Cuántos operativos hay?», «¿Cuál es el valor total de la Bodega?».
        </Text>
      </View>

      {pendienteRegistro ? (
        <View style={styles.pendienteCard}>
          <Text style={styles.pendienteTitulo}>Registro en curso</Text>
          <Text style={styles.pendienteTexto}>{resumenPendiente(pendienteRegistro)}</Text>
          {pendienteRegistro.esperando === 'ubicacion' ? (
            <Text style={styles.pendienteHint}>Falta la ubicación…</Text>
          ) : null}
          {pendienteRegistro.esperando !== 'ubicacion' ? (
            <Pressable
              testID="confirmar-registro-ia"
              accessibilityRole="button"
              style={({ pressed }) => [styles.botonConfirmar, pressed && styles.botonPresionado]}
              onPress={confirmarRegistro}
              disabled={guardando}
            >
              <Text style={styles.textoBotonConfirmar}>{guardando ? 'Guardando…' : 'Confirmar y guardar'}</Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="cancelar-registro-ia"
            accessibilityRole="button"
            accessibilityLabel="Cancelar registro pendiente"
            style={({ pressed }) => [styles.botonSecundario, pressed && styles.botonPresionado]}
            onPress={cancelarPendiente}
            disabled={guardando}
          >
            <Text style={styles.textoBotonSecundario}>Cancelar registro</Text>
          </Pressable>
        </View>
      ) : null}

      {!pendienteRegistro ? <View style={styles.equipoCard}>
        <Text style={styles.etiquetaBusqueda}>Buscar equipo</Text>
        <TextInput
          testID="buscar-equipo-chat"
          value={busquedaEquipo}
          onChangeText={setBusquedaEquipo}
          placeholder="Nombre o código (ej. INV-0049)"
          placeholderTextColor="#64748B"
          accessibilityLabel="Buscar equipo para consultar por nombre o código"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.entradaSelector}
        />
        {consultaEquipo ? (
          <View style={styles.resultadosEquipo}>
            {equiposCoincidentes.length ? (
              <>
                <Text style={styles.resultadosEtiqueta}>Selecciona un equipo</Text>
                {equiposCoincidentes.map((item) => (
                  <Pressable
                    key={item.id}
                    testID={`seleccionar-equipo-${item.codigo}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Consultar ${item.nombre}, código ${item.codigo}`}
                    style={({ pressed }) => [styles.resultadoEquipo, pressed && styles.botonPresionado]}
                    onPress={() => seleccionarEquipo(item)}
                  >
                    <View style={styles.resultadoEquipoTexto}>
                      <Text style={styles.resultadoEquipoNombre} numberOfLines={1}>{item.nombre}</Text>
                      <Text style={styles.resultadoEquipoCodigo}>{item.codigo}</Text>
                    </View>
                    <Text style={styles.resultadoEquipoEstado}>{item.estado}</Text>
                  </Pressable>
                ))}
                {todosLosEquiposCoincidentes.length > 6 ? (
                  <Text style={styles.resultadosNota}>Se muestran 6 coincidencias. Escribe más para acotar.</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.sinResultados}>No hay equipos que coincidan. Revisa el nombre o código.</Text>
            )}
          </View>
        ) : null}

        <View style={styles.divisorEquipo} />
        <Text style={styles.etiquetaEquipo}>Equipo seleccionado</Text>
        <Text testID="equipo-seleccionado" style={styles.nombreEquipo}>
          {equipoActivo?.nombre ?? 'No hay equipos disponibles'}
        </Text>
        <Text style={styles.codigoEquipo}>{equipoActivo?.codigo ?? 'Sin código'}</Text>
        {equipoActivo ? (
          <View style={styles.datosEquipo}>
            <Text style={styles.datoEquipo}>Precio {equipoActivo.precioTipo === 'estimado' ? 'estimado' : 'registrado'}: {equipoActivo.precio == null ? 'No registrado' : dinero(equipoActivo.precio)}</Text>
            <Text style={styles.datoEquipo}>Descripción: {equipoActivo.caracteristicas?.trim() || 'No registrada'}</Text>
            {equipoContextoId != null && String(equipoActivo?.id) === String(equipoContextoId) ? (
              <Text style={styles.contextoActivo}>Contexto activo: recuerdo este equipo para las siguientes preguntas.</Text>
            ) : null}
          </View>
        ) : null}
        <Pressable
          testID="siguiente-equipo"
          accessibilityRole="button"
          accessibilityLabel="Seleccionar el siguiente equipo"
          style={({ pressed }) => [styles.botonSecundario, pressed && styles.botonPresionado]}
          onPress={seleccionarSiguiente}
          disabled={!equipos.length}
        >
          <Text style={styles.textoBotonSecundario}>Siguiente equipo</Text>
        </Pressable>
      </View> : null}

      <View style={styles.consultaCard}>
        <Text style={styles.preguntaLabel}>
          {pendienteRegistro?.esperando === 'ubicacion'
            ? 'Indica la ubicación (voz o texto)'
            : 'Habla o escribe la orden'}
        </Text>
        <View style={[styles.formulario, formularioEnFila && styles.formularioFila]}>
          <TextInput
            testID="pregunta-ia"
            value={pregunta}
            onChangeText={(texto) => { setPregunta(texto); if (!pendienteRegistro) setRespuesta(''); }}
            onSubmitEditing={consultar}
            placeholder={
              pendienteRegistro?.esperando === 'ubicacion'
                ? 'Ej.: Bodega'
                : 'Ej.: ¿Cuántos laptops hay?'
            }
            placeholderTextColor="#64748B"
            accessibilityLabel="Pregunta u orden para el asistente"
            autoCapitalize="sentences"
            autoCorrect
            returnKeyType="send"
            style={styles.entrada}
            editable={!guardando}
          />
          <Pressable
            testID="voz-ia"
            accessibilityRole="button"
            accessibilityLabel={escuchando ? 'Detener micrófono' : 'Hablar con el asistente'}
            style={({ pressed }) => [
              styles.botonVoz,
              escuchando && styles.botonVozActivo,
              formularioEnFila && styles.botonEnFila,
              pressed && styles.botonPresionado,
            ]}
            onPress={iniciarVoz}
            disabled={guardando}
          >
            <Text style={styles.textoBotonVoz}>{escuchando ? 'Parar' : 'Mic'}</Text>
          </Pressable>
          <Pressable
            testID="consultar-ia"
            accessibilityRole="button"
            accessibilityLabel="Enviar al asistente"
            style={({ pressed }) => [styles.botonPrincipal, formularioEnFila && styles.botonEnFila, pressed && styles.botonPresionado]}
            onPress={consultar}
            disabled={guardando}
          >
            <Text style={styles.textoBotonPrincipal}>
          {guardando ? 'Guardando…' : pendienteRegistro?.esperando === 'ubicacion' ? 'Continuar' : 'Enviar'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.resultadoCard} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={styles.resultadoTitulo}>Respuesta</Text>
        <Text testID="resultado-ia" style={styles.resultadoTexto}>
        {respuesta || 'Pulsa Mic y di la orden, o escríbela. Antes de guardar podrás revisar el borrador.'}
        </Text>
      </View>
      <Text style={styles.nota}>
        Las órdenes crean un borrador que debes confirmar. Las consultas usan los datos del inventario.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, minHeight: 0, backgroundColor: '#F8FAFC' },
  pantallaWeb: { overflowY: 'auto', overscrollBehaviorY: 'contain', touchAction: 'pan-y' },
  contenido: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 16, paddingBottom: 32, gap: 16 },
  encabezado: { gap: 6 },
  titulo: { fontSize: 24, fontWeight: '800', color: '#0F172A' },
  introduccion: { color: '#475569', fontSize: 14, lineHeight: 21 },
  pendienteCard: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 12, padding: 14, gap: 8 },
  pendienteTitulo: { color: '#065F46', fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  pendienteTexto: { color: '#134E4A', fontSize: 14, lineHeight: 20 },
  pendienteHint: { color: '#0F766E', fontSize: 13, fontWeight: '600' },
  botonConfirmar: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 9, backgroundColor: '#0F766E' },
  textoBotonConfirmar: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  equipoCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 16, gap: 6 },
  etiquetaBusqueda: { color: '#1E293B', fontSize: 13, fontWeight: '700', marginBottom: 2 },
  entradaSelector: { minHeight: 46, borderWidth: 1, borderColor: '#94A3B8', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#FFFFFF', color: '#0F172A', fontSize: 14 },
  resultadosEquipo: { borderWidth: 1, borderColor: '#D7E4E1', borderRadius: 10, overflow: 'hidden', backgroundColor: '#F8FAF9', marginTop: 2 },
  resultadosEtiqueta: { color: '#64748B', fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingTop: 9, paddingBottom: 4 },
  resultadoEquipo: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#E2ECE9' },
  resultadoEquipoTexto: { flex: 1, minWidth: 0, gap: 2 },
  resultadoEquipoNombre: { color: '#0F172A', fontSize: 13, fontWeight: '700' },
  resultadoEquipoCodigo: { color: '#0F766E', fontSize: 11, fontWeight: '700' },
  resultadoEquipoEstado: { color: '#475569', fontSize: 10, textAlign: 'right' },
  resultadosNota: { color: '#64748B', fontSize: 11, lineHeight: 16, padding: 9 },
  sinResultados: { color: '#64748B', fontSize: 12, lineHeight: 18, padding: 10 },
  divisorEquipo: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 5 },
  etiquetaEquipo: { color: '#64748B', fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  nombreEquipo: { color: '#0F172A', fontSize: 19, fontWeight: '800' },
  codigoEquipo: { color: '#475569', fontSize: 13, marginBottom: 4 },
  datosEquipo: { gap: 5, marginBottom: 8 },
  datoEquipo: { color: '#334155', fontSize: 13, lineHeight: 19 },
  contextoActivo: { color: '#0F766E', fontSize: 11, fontStyle: 'italic', marginTop: 4 },
  consultaCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 16, gap: 10 },
  preguntaLabel: { color: '#1E293B', fontSize: 14, fontWeight: '700' },
  formulario: { gap: 10 },
  formularioFila: { flexDirection: 'row', alignItems: 'center' },
  entrada: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: '#64748B', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: '#FFFFFF', color: '#0F172A', fontSize: 15 },
  botonPrincipal: { minHeight: 48, borderRadius: 9, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F766E' },
  botonVoz: { minHeight: 48, minWidth: 56, borderRadius: 9, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#334155' },
  botonVozActivo: { backgroundColor: '#B45309' },
  botonEnFila: { marginLeft: 8 },
  textoBotonPrincipal: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  textoBotonVoz: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  botonSecundario: { minHeight: 40, borderRadius: 9, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E8F0', marginTop: 4 },
  textoBotonSecundario: { color: '#334155', fontSize: 13, fontWeight: '700' },
  botonPresionado: { opacity: 0.85 },
  resultadoCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 16, gap: 8 },
  resultadoTitulo: { color: '#0F766E', fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  resultadoTexto: { color: '#0F172A', fontSize: 15, lineHeight: 22 },
  nota: { color: '#64748B', fontSize: 12, lineHeight: 18 },
});

export default AsistenteIA;
export { AsistenteIA };
