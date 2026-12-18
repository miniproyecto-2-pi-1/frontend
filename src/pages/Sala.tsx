import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiFetch } from "../api";
import { EstadoConexionSala } from "../components/EstadoConexionSala";
import { MenuAcciones } from "../components/MenuAcciones";
import { ThemeToggle } from "../components/ThemeToggle";
import { EsperaServidor } from "../components/EsperaServidor";
import { AvisoSalaEliminada } from "../components/sala/AvisoSalaEliminada";
import { AvisoFijo, AvisosSala } from "../components/sala/AvisosSala";
import { BotonPantalla } from "../components/sala/BotonPantalla";
import { EstadoEntrada } from "../components/sala/EstadoEntrada";
import { ListaPersonas } from "../components/sala/ListaPersonas";
import { MenuMas } from "../components/sala/MenuMas";
import { ModalAtajos } from "../components/sala/ModalAtajos";
import { ModalDispositivos } from "../components/sala/ModalDispositivos";
import { ModalEditarSala } from "../components/sala/ModalEditarSala";
import { ModalElegirPantalla } from "../components/sala/ModalElegirPantalla";
import { ModalExpulsar } from "../components/sala/ModalExpulsar";
import { ModalEliminarSala } from "../components/sala/ModalEliminarSala";
import { VentanaPedirPermiso, VentanaPermisoDenegado } from "../components/sala/PermisosMedios";
import { MosaicoPersonas } from "../components/sala/MosaicoPersonas";
import { PanelModeracion } from "../components/sala/PanelModeracion";
import { PanelChat } from "../components/sala/PanelChat";
import { SonidoRemoto } from "../components/sala/SonidoRemoto";
import { enlaceDeSala } from "../validacionSala";
import { ATAJOS, useAtajos } from "../hooks/useAtajos";
import { useHistorialSala } from "../hooks/useHistorialSala";
import { useMediosPropios } from "../hooks/useMediosPropios";
import { useMensajesSala } from "../hooks/useMensajesSala";
import { REACCIONES, useParticipacion } from "../hooks/useParticipacion";
import { useSalaPersonas } from "../hooks/useSalaPersonas";
import { useSalaTiempoReal } from "../hooks/useSalaTiempoReal";
import { useTitulo } from "../hooks/useTitulo";
import { useVideollamada } from "../hooks/useVideollamada";
import type { EstadoPersona } from "../components/sala/estadoPersona";
import type { MensajeFijado, Persona } from "../tipos";
import { useSesion } from "../sesion/SesionContext";
import type { OrdenAnfitrion } from "../tiempoReal";
import type { SalaPropia } from "./MisSalas";

// Confirmación que se ve en Mis salas al salir (como en el prototipo).
const AVISO_SALIDA = "Saliste de la sala. Tu cámara y tu micrófono se apagaron.";

// «Silenciar a los demás»: una persona y un parlante. Con ondas, se oye a los demás; con una X, están silenciados.
const RUTA_PERSONA_ALTAVOZ = "M6.5 10a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6M1.5 19.5v-1a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v1M13.5 10v4h2l3 2.5v-9l-3 2.5Z";
const RUTA_SONIDO = `${RUTA_PERSONA_ALTAVOZ}M20.5 9.5a3.5 3.5 0 0 1 0 5`;
const RUTA_SIN_SONIDO = `${RUTA_PERSONA_ALTAVOZ}M20 10l3 4M23 10l-3 4`;

// Cuando desaparece lo que tenía el foco, pasa a un botón de la barra (el micrófono, o el que se diga) para no volver al principio de la página.
// (La barra se pinta dos veces: se toma la que se ve.)
function enfocarControl(control: "microfono" | "pantalla" = "microfono") {
  const botones = Array.from(document.querySelectorAll<HTMLButtonElement>(`[data-control="${control}"]`));
  botones.find((boton) => boton.offsetParent !== null)?.focus();
}

// Cada control de la barra lleva su nombre escrito debajo (tablet y computador): un ícono solo no dice qué hace. Es
// decorativo (aria-hidden) porque el botón ya tiene su nombre accesible. En celular no cabe: ahí quedan solo los íconos.
function Etiquetado({ texto, className = "", children }: { texto: string; className?: string; children: ReactNode }) {
  return (
    <div className={`flex flex-col items-center gap-1 ${className}`}>
      {children}
      <span aria-hidden="true" className="hidden text-[11px] font-semibold leading-none text-suave md:block acostado:hidden">
        {texto}
      </span>
    </div>
  );
}

// Solo el ícono de enlace, junto al botón del ID. El nombre aparece en un aviso al acercar el mouse o enfocar con el teclado
// (y lo lee el lector de pantalla por aria-label).
function BotonCopiarEnlace({ etiqueta, alPulsar }: { etiqueta: string; alPulsar: () => void }) {
  return (
    <span className="group/enlace relative inline-flex">
      <button
        type="button"
        aria-label={etiqueta}

        onClick={alPulsar}
        className="inline-flex size-9 items-center justify-center rounded-xl bg-principal-suave text-enlace transition-colors hover:bg-principal hover:text-white"
      >
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-full z-40 mt-2 w-max -translate-x-1/2 rounded-lg bg-texto px-2.5 py-1 text-xs font-semibold text-fondo opacity-0 shadow-lg transition-opacity group-hover/enlace:opacity-100 group-focus-within/enlace:opacity-100"
      >
        Copiar enlace
      </span>
    </span>
  );
}

const CLASE_ACCION = "min-h-8 w-full rounded-lg px-2.5 text-left text-xs font-bold text-enlace hover:bg-principal-suave";

export function Sala() {
  const { id = "" } = useParams();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const { usuario } = useSesion();

  const creada = (ubicacion.state as { salaCreada?: boolean } | null)?.salaCreada === true;
  // El aviso «Sala creada» se ve 5 segundos, contados desde que se entra, y se va solo.
  const [mostrarCreada, setMostrarCreada] = useState(creada);

  const [sala, setSala] = useState<SalaPropia | null>(null);
  // Mensaje fijado arriba del chat: llega al cargar la sala y cada vez que el anfitrión lo cambia.
  const [mensajeFijado, setMensajeFijado] = useState<MensajeFijado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [momentoMensaje, setMomentoMensaje] = useState(0);
  const [intento, setIntento] = useState(0);
  // Acciones del anfitrión (US-07): editar el nombre de la sala.
  const [editando, setEditando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [eligiendoPantalla, setEligiendoPantalla] = useState(false);
  // El anfitrión eliminó la sala mientras estabas dentro (evento «sala-eliminada»).
  const [eliminadaPorAnfitrion, setEliminadaPorAnfitrion] = useState(false);
  const iniciadorRef = useRef<HTMLButtonElement | null>(null);
  // La parte izquierda tiene dos pestañas: el chat y los participantes.
  const [pestana, setPestana] = useState<"chat" | "personas">("chat");
  // El panel de la derecha siempre está a la vista.
  const panelVisible = true;
  // Al abrirse el teclado del celular queda menos alto: lo que se está escribiendo se trae otra vez a la vista, por
  // encima de la barra. Solo en celular: en computador la sala no se desplaza.
  useEffect(() => {
    const alCambiarAlto = () => {
      const campo = document.activeElement;
      if (window.innerWidth < 1024 && campo?.matches("#panel-sala :is(input, textarea)")) campo.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("resize", alCambiarAlto);
    window.visualViewport?.addEventListener("resize", alCambiarAlto);
    return () => {
      window.removeEventListener("resize", alCambiarAlto);
      window.visualViewport?.removeEventListener("resize", alCambiarAlto);
    };
  }, []);
  const botonChat = useRef<HTMLButtonElement>(null);
  const botonPersonas = useRef<HTMLButtonElement>(null);

  // Pestañas con el teclado: flechas izquierda y derecha, Inicio y Fin cambian de pestaña y mueven el foco.
  function alPulsarPestana(evento: KeyboardEvent) {
    const claves = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!claves.includes(evento.key)) return;
    evento.preventDefault();
    const siguiente = evento.key === "Home" ? "chat" : evento.key === "End" ? "personas" : pestana === "chat" ? "personas" : "chat";
    setPestana(siguiente);
    (siguiente === "chat" ? botonChat : botonPersonas).current?.focus();
  }

  useTitulo(sala?.nombre ?? "Sala");

  // Tu cámara y tu micrófono (US-12). Se apagan solos al salir de la sala.
  const medios = useMediosPropios(id);
  const [verPasos, setVerPasos] = useState(false);

  useEffect(() => {
    setVerPasos(medios.estado === "denegado");
  }, [medios.estado]);

  // Con la sala cargada se abre el tiempo real y se entra a ella con su ID oficial (US-08).
  const tiempoReal = useSalaTiempoReal(sala?.id ?? "", sala !== null);
  useEffect(() => {
    if (!creada || !tiempoReal.unida) return;
    const temporizador = setTimeout(() => setMostrarCreada(false), 5000);
    return () => clearTimeout(temporizador);
  }, [creada, tiempoReal.unida]);
  // Mensajes del chat (US-10).
  const { mensajes, fusionar } = useMensajesSala(tiempoReal.cliente);
  // Historial: los últimos mensajes guardados se piden al entrar a la sala (US-11).
  const historial = useHistorialSala(sala?.id ?? "", tiempoReal.unida, fusionar);
  // Videollamada (US-12): se entra cuando ya estás en la sala y resolviste los permisos.
  const videollamada = useVideollamada(sala?.id ?? "", tiempoReal.unida ? tiempoReal.cliente : null, medios);
  // Personas conectadas y avisos de quién entra o sale (US-10).
  const miUid = usuario?.uid ?? "";
  const { personas: conectadas, avisos } = useSalaPersonas(tiempoReal.cliente, miUid);
  // Tú siempre apareces en la lista de participantes, aunque el servidor todavía no haya enviado la lista.
  const personas =
    !usuario || conectadas.some((p) => p.uid === miUid)
      ? conectadas
      : [{ uid: usuario.uid, username: usuario.username, avatar: usuario.avatar }, ...conectadas];

  // Manos, reacciones y moderación. «moderacion» solo le llega al anfitrión.
  const participacion = useParticipacion(tiempoReal.cliente, sala?.id ?? "", personas, miUid);
  const { moderacion, manos } = participacion;
  const manoLevantada = manos.includes(miUid);
  const alternarMano = () => void participacion.enviar("mano:estado", { levantada: !manoLevantada });
  const [porExpulsar, setPorExpulsar] = useState<Persona | null>(null);

  // El anfitrión apagó mi micrófono o detuvo mi pantalla. Se usa siempre la última versión de estas funciones.
  const alRecibirOrden = useRef<(orden: OrdenAnfitrion) => void>(() => undefined);
  alRecibirOrden.current = (orden) => {
    if (orden === "silenciado") {
      if (medios.silenciar()) participacion.avisar("El anfitrión apagó tu micrófono. Puedes volver a encenderlo.", "anfitrion");
    } else if (orden === "camara-apagada") {
      // Solo se apaga: nadie puede encender la cámara de otra persona.
      if (medios.camara) {
        void medios.alternarCamara();
        participacion.avisar("El anfitrión apagó tu cámara. Puedes volver a encenderla.", "anfitrion");
      }
    } else {
      videollamada.dejarPantalla();
      participacion.avisar("El anfitrión detuvo tu pantalla compartida.", "anfitrion");
    }
  };
  useEffect(() => tiempoReal.cliente?.alOrdenAnfitrion((orden) => alRecibirOrden.current(orden)), [tiempoReal.cliente]);

  // Fuera de la sala (en espera, sin aceptar o expulsado) no queda nada encendido ni ninguna ventana abierta.
  const fuera = tiempoReal.entrada !== null && tiempoReal.entrada !== "dentro";
  useEffect(() => {
    if (!fuera) return;
    medios.reiniciar();
    setVentana(null);
  }, [fuera]);

  // Solo el anfitrión: fija un mensaje del chat arriba para todos, o lo quita (null).
  async function fijarMensaje(mensajeId: string | null) {
    if (await participacion.enviar("anfitrion:fijar-mensaje", mensajeId ? { mensajeId } : {})) {
      avisar(mensajeId ? "Mensaje fijado para todos" : "Mensaje fijado quitado", 2000);
    }
  }

  // La sala de espera se activa y se quita desde Participantes.
  async function cambiarEspera(activa: boolean) {
    if (await participacion.enviar("anfitrion:sala-espera", { activa })) {
      avisar(activa ? "Sala de espera activada: tú aceptas quién entra" : "Sala de espera desactivada");
    }
  }

  // El aviso «alguien está por entrar» lleva a Participantes, donde se acepta o se rechaza.
  function irAQuienEspera() {
    setPestana("personas");
    // La pestaña tarda un instante en verse: el foco va al primer «Aceptar», para admitir con el teclado.
    setTimeout(() => {
      const aceptar = document.querySelector<HTMLButtonElement>('#panel-personas button[aria-label^="Aceptar a"]');
      (aceptar ?? botonPersonas.current)?.focus();
      document.getElementById("moderacion-sala")?.scrollIntoView({ block: "nearest" });
    }, 80);
  }

  async function responderEntrada(uid: string, aceptar: boolean) {
    if (await participacion.enviar("anfitrion:admitir", { uid, aceptar })) enfocarControl();
  }

  // Cambios que hace el anfitrión con la sala abierta: nuevo nombre o eliminación (US-07).
  useEffect(() => {
    const cliente = tiempoReal.cliente;
    if (!cliente) return;
    const quitarEliminada = cliente.alSalaEliminada(() => {
      medios.detener();
      setEditando(false);
      setEliminando(false);
      setEliminadaPorAnfitrion(true);
    });
    const quitarFijado = cliente.alMensajeFijado(setMensajeFijado);
    const quitarActualizada = cliente.alSalaActualizada((nombre) => {
      setSala((actual) => (actual ? { ...actual, nombre } : actual));
      avisar(`El anfitrión cambió el nombre de la sala a «${nombre}»`);
    });
    return () => {
      quitarEliminada();
      quitarActualizada();
      quitarFijado();
    };
  }, [tiempoReal.cliente]);

  useEffect(() => {
    const control = new AbortController();

    setCargando(true);
    setError("");

    apiFetch<SalaPropia>(`/api/v1/rooms/${encodeURIComponent(id)}`, { signal: control.signal })
      .then(setSala)
      .catch((e: unknown) => {
        if (control.signal.aborted) return;

        if (e instanceof ApiError && (e.code === "ROOM_NOT_FOUND" || e.status === 404)) {
          setError("Sala no encontrada. Revisa el ID.");
        } else {
          setError("No pudimos cargar la sala. Revisa tu conexión e inténtalo de nuevo.");
        }
      })
      .finally(() => {
        if (!control.signal.aborted) setCargando(false);
      });

    return () => control.abort();
  }, [id, intento]);

  // Los avisos verdes se van solos: «ID copiado» a los 2 segundos y los demás (sala actualizada…) a los 3.
  // El temporizador se reinicia si llega otro aviso.
  const temporizadorAviso = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current);
    },
    [],
  );

  function avisar(texto: string, milisegundos = 3000) {
    setMensaje(texto);
    setMomentoMensaje(Date.now());
    if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current);
    temporizadorAviso.current = setTimeout(() => setMensaje((actual) => (actual === texto ? "" : actual)), milisegundos);
  }

  async function copiarEnlace() {
    let texto: string;
    try {
      await navigator.clipboard.writeText(enlaceDeSala(sala?.id ?? id));
      texto = "Enlace copiado. Quien lo abra entra directo a la sala.";
    } catch {
      texto = "No pudimos copiar el enlace. Inténtalo de nuevo.";
    }
    avisar(texto, 2500);
  }

  async function copiar() {
    const idSala = sala?.id ?? id;
    let texto: string;
    try {
      await navigator.clipboard.writeText(idSala);
      texto = `ID copiado: ${idSala}`;
    } catch {
      texto = "No pudimos copiar el ID. Inténtalo de nuevo.";
    }
    avisar(texto, 2000);
  }

  // Un solo aviso a la vez: el de una acción reciente (copiar, editar…) tiene prioridad sobre «Sala creada» (5 s).
  const aviso = mensaje || (creada && mostrarCreada ? "Sala creada. Eres su anfitrión." : "");
  // La key cambia con cada aviso: así el lector de pantalla también anuncia uno repetido («ID copiado» dos veces).
  const avisosPropios = aviso ? [{ id: mensaje ? -momentoMensaje : 0, texto: aviso, momento: mensaje ? momentoMensaje : 0, tipo: "hecho" as const }] : [];

  const ICONO_ATRAS = (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );

  // Mensajes que ocupan el centro de la pantalla (cargando, errores, entrando).
  const centro = (contenido: ReactNode) => <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto p-4">{contenido}</div>;

  const icono = (rutas: ReactNode, tam = 21) => (
    <svg aria-hidden="true" width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {rutas}
    </svg>
  );

  const sinMedios = medios.estado === "denegado" || medios.estado === "omitido" || medios.estado === "fallo";

  // Sin permiso o sin dispositivo, el botón lleva a pedirlo otra vez (o a los pasos para habilitarlo).
  function activarMedios() {
    if (medios.estado === "denegado") setVerPasos(true);
    else if (medios.estado !== "pidiendo") void medios.pedir();
  }

  async function pulsarMicrofono() {
    if (!medios.flujo) return activarMedios();
    const quedo = await medios.alternarMicrofono();
    avisar(quedo === null ? "No pudimos encender el micrófono." : quedo ? "Micrófono encendido" : "Micrófono apagado", 2000);
  }

  async function pulsarCamara() {
    if (!medios.flujo) return activarMedios();
    const quedo = await medios.alternarCamara();
    avisar(quedo === null ? "No pudimos encender la cámara." : quedo ? "Cámara encendida" : "Cámara apagada", 2000);
  }

  // Antes del selector del navegador se explica qué se va a elegir (una sola vez por sesión del navegador).
  function pedirCompartir() {
    if (sessionStorage.getItem("pantallaExplicada")) return void videollamada.compartirPantalla();
    iniciadorRef.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    setEligiendoPantalla(true);
  }

  // Compartir pantalla (US-14). En celular los navegadores no lo permiten: el botón lo explica.
  const sePuedeCompartir = Boolean(navigator.mediaDevices?.getDisplayMedia);
  const comparto = videollamada.pantalla !== null;
  const presentador = videollamada.remotos.find((r) => r.pantalla);
  const hayPantalla = comparto || presentador !== undefined;
  const nombrePresentador = presentador?.uid === miUid ? "Tú, en otra pestaña," : presentador?.username;
  const motivoSinPantalla = comparto
    ? ""
    : !sePuedeCompartir
      ? "Tu navegador no permite compartir pantalla. Usa un computador."
      : presentador
        ? `${nombrePresentador} está compartiendo su pantalla`
        : videollamada.estado !== "dentro"
          ? "Podrás compartir tu pantalla cuando entres a la videollamada."
          : "";

  // Al empezar queda el aviso fijo «Estás presentando tu pantalla»; al terminar (también desde el botón del navegador) se confirma.
  const compartiaAntes = useRef(false);
  useEffect(() => {
    if (!compartiaAntes.current && comparto) participacion.avisar("Estás presentando tu pantalla", "anuncio");
    if (compartiaAntes.current && !comparto) avisar("Dejaste de compartir tu pantalla", 2000);
    compartiaAntes.current = comparto;
  }, [comparto]);

  const mediosPropios = { flujo: medios.flujo, camara: medios.camara, microfono: medios.microfono, encendiendo: medios.estado === "pidiendo", pantalla: videollamada.pantalla };

  const claseBoton = "relative inline-flex size-11 shrink-0 items-center justify-center rounded-2xl transition-colors sm:size-12 acostado:size-10";

  // Barra de controles flotante: micrófono, cámara, compartir pantalla y salir.
  // Silenciar a los demás: control de volumen que pide la accesibilidad (S4-C09). No afecta tu micrófono.
  const [silenciado, setSilenciado] = useState(false);
  function alternarSilencio() {
    setSilenciado(!silenciado);
    avisar(silenciado ? "Vuelves a oír a los demás" : "Silenciaste a los demás", 2000);
  }
  // Volumen de cada persona, solo para mí (uid → 0 a 1), y a quién quiero ver en grande.
  const [volumenes, setVolumenes] = useState<Record<string, number>>({});
  const [fijado, setFijado] = useState<string | null>(null);
  const hayDestacada = hayPantalla || personas.some((p) => p.uid === fijado);

  // Mensajes que llegaron mientras se miraba la otra pestaña.
  const [sinLeer, setSinLeer] = useState(0);
  const viendoChat = useRef(true);
  viendoChat.current = pestana === "chat";
  useEffect(() => {
    if (pestana === "chat") setSinLeer(0);
  }, [pestana]);
  useEffect(() => {
    setSinLeer(0);
    return tiempoReal.cliente?.alMensaje((m) => {
      if (!viendoChat.current && m.uid !== miUid) setSinLeer((n) => n + 1);
    });
  }, [tiempoReal.cliente, miUid]);

  const [ventana, setVentana] = useState<"dispositivos" | "atajos" | null>(null);
  useAtajos(tiempoReal.unida, { microfono: () => void pulsarMicrofono(), camara: () => void pulsarCamara(), mano: alternarMano });

  // Los mensajes del cuadro de video se pueden cerrar. Vuelven si la situación cambia: otro estado de los permisos,
  // o quedarte otra vez a solas después de haber tenido compañía.
  const [permisosCerrado, setPermisosCerrado] = useState(false);
  useEffect(() => setPermisosCerrado(false), [medios.estado, id]);
  const mostrarPermisos = sinMedios && !permisosCerrado;
  // Estado vacío (US-09): solo estás tú. El aviso va al final de la lista de Participantes.
  const mostrarInvitacion = personas.length === 1;

  // La X de un mensaje.
  const botonCerrar = (texto: string, alCerrar: () => void) => (
    <button
      type="button"
      aria-label={texto}
      title={texto}
      onClick={() => {
        alCerrar();
        enfocarControl();
      }}
      className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-black/10 dark:hover:bg-white/10"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );

  // Lo que el anfitrión puede hacer con otra persona, en la lista de participantes. El servidor vuelve a revisar el permiso.
  const accionesDe = (persona: Persona, estado: EstadoPersona) => {
    if (!moderacion) return null;
    const { uid, username } = persona;
    return (
      <div className="flex flex-col gap-0.5 border-t border-borde pt-1.5">
        {estado.medios?.microfono && (
          <button type="button" className={CLASE_ACCION} onClick={() => void participacion.enviar("anfitrion:silenciar", { uid })}>
            Apagar su micrófono
          </button>
        )}
        {estado.medios?.camara && (
          <button type="button" className={CLASE_ACCION} onClick={() => void participacion.enviar("anfitrion:apagar-camara", { uid })}>
            Apagar su cámara
          </button>
        )}
        {estado.presentando && (
          <button type="button" className={CLASE_ACCION} onClick={() => void participacion.enviar("anfitrion:detener-pantalla", { uid })}>
            Detener su pantalla
          </button>
        )}
        {manos.includes(uid) && (
          <button type="button" className={CLASE_ACCION} onClick={() => void participacion.enviar("anfitrion:bajar-mano", { uid })}>
            Bajar su mano
          </button>
        )}
        <button
          type="button"
          aria-label={`Sacar a ${username} de la sala`}
          className={`${CLASE_ACCION} text-error`}
          onClick={(e) => {
            iniciadorRef.current = e.currentTarget;
            setPorExpulsar(persona);
          }}
        >
          Sacar de la sala
        </button>
      </div>
    );
  };

  // Avisos que se quedan, en el orden de la pila: primero lo que me pasa a mí.
  const fijos = (
    <>
      {videollamada.estado === "rechazada" && (
        <AvisoFijo
          color="error"
          icono="error"
          anunciar
          accion={
            <button type="button" onClick={videollamada.reintentar} className="min-h-8 font-bold underline">
              Intentar de nuevo
            </button>
          }
        >
          {videollamada.error}
        </AvisoFijo>
      )}
      {comparto && (
        <AvisoFijo
          color="principal"
          icono="pantalla"
          accion={
            <button
              type="button"
              onClick={() => {
                videollamada.dejarPantalla();
                enfocarControl("pantalla");
              }}
              className="min-h-8 rounded-xl bg-sala-tarjeta px-3 font-bold text-enlace hover:bg-principal-suave"
            >
              Dejar de compartir
            </button>
          }
        >
          Estás presentando tu pantalla
        </AvisoFijo>
      )}
      {mostrarPermisos && (
        <AvisoFijo
          color="neutro"
          icono="error"
          iconoClase="text-error"
          anunciar
          accion={
            <button type="button" onClick={activarMedios} className="min-h-9 w-full rounded-xl bg-principal px-3 font-bold text-white hover:bg-enlace dark:hover:text-fondo">
              {medios.estado === "denegado" ? "Cómo activarlos" : medios.estado === "fallo" ? "Reintentar" : "Activarlos"}
            </button>
          }
          cerrar={botonCerrar("Cerrar el aviso de cámara y micrófono", () => setPermisosCerrado(true))}
        >
          {medios.estado === "denegado"
            ? "Tu cámara y tu micrófono están bloqueados. Los demás no te ven ni te escuchan, pero puedes usar el chat."
            : medios.estado === "fallo"
              ? medios.error
              : "Entraste sin cámara ni micrófono. Los demás no te ven ni te escuchan, pero puedes usar el chat."}
        </AvisoFijo>
      )}
      {!comparto && presentador && (
        <AvisoFijo color="info" icono="pantalla">
          {nombrePresentador} está presentando su pantalla
        </AvisoFijo>
      )}
      {/* Alguien espera entrar (solo el anfitrión). La lista completa está en Participantes. */}
      {moderacion && moderacion.esperando.length > 0 && (
        <AvisoFijo
          color="info"
          icono="anfitrion"
          accion={
            <button
              type="button"
              onClick={irAQuienEspera}
              className="min-h-8 rounded-xl bg-sala-tarjeta px-3 font-bold text-enlace hover:bg-principal-suave"
            >
              Ver en Participantes
            </button>
          }
        >
          <b>{moderacion.esperando[0].username}</b> está por entrar
          {moderacion.esperando.length > 1 && ` · y ${moderacion.esperando.length - 1} más`}
        </AvisoFijo>
      )}
    </>
  );

  const barraControles = (
    <div
      role="toolbar"
      aria-label="Controles de la sala"
      className="flex max-w-[calc(100vw-1.5rem)] items-center gap-1.5 rounded-[22px] bg-sala-tarjeta px-2 py-2 shadow-[0_10px_34px_rgba(80,50,160,0.2)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.55)] dark:ring-1 dark:ring-white/10 sm:gap-2.5 sm:px-3.5 sm:py-2.5 acostado:flex-col acostado:gap-1 acostado:p-1.5"
    >
      <Etiquetado texto="Micrófono">
      <button
        type="button"
        data-control="microfono"
        onClick={() => void pulsarMicrofono()}
        aria-disabled={medios.estado === "pidiendo"}
        aria-label={medios.microfono ? "Apagar micrófono" : "Encender micrófono"}
        aria-keyshortcuts={ATAJOS.microfono.aria}
        title={`${medios.microfono ? "Apagar micrófono" : "Encender micrófono"} (${ATAJOS.microfono.texto})`}
        className={`${claseBoton} ${medios.microfono ? "bg-sala-campo text-texto hover:bg-principal-suave" : "bg-error-fondo text-error"}`}
      >
        {icono(
          medios.microfono ? (
            <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3" />
          ) : (
            <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18" />
          ),
        )}
      </button>
      </Etiquetado>
      <Etiquetado texto="Cámara">
      <button
        type="button"
        onClick={() => void pulsarCamara()}
        aria-disabled={medios.estado === "pidiendo"}
        aria-label={medios.camara ? "Apagar cámara" : "Encender cámara"}
        aria-keyshortcuts={ATAJOS.camara.aria}
        title={`${medios.camara ? "Apagar cámara" : "Encender cámara"} (${ATAJOS.camara.texto})`}
        className={`${claseBoton} ${medios.camara ? "bg-sala-campo text-texto hover:bg-principal-suave" : "bg-error-fondo text-error"}`}
      >
        {icono(
          medios.camara ? (
            <path d="M3 7h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3ZM15 11l6-3v8l-6-3" />
          ) : (
            <path d="M10.6 7H13a2 2 0 0 1 2 2v2.4M15 11l6-3v8l-2.2-1.1M3 7h2M3 7v8a2 2 0 0 0 2 2h8a2 2 0 0 0 1.4-.6M3 3l18 18" />
          ),
        )}
      </button>
      </Etiquetado>
      <Etiquetado texto="Compartir">
      <BotonPantalla
        compartiendo={comparto}
        motivo={motivoSinPantalla}
        alPulsar={comparto ? videollamada.dejarPantalla : () => pedirCompartir()}
        className={claseBoton}
      >
        {icono(<path d={comparto ? "M3 5h18v11H3ZM8 20h8M12 16v4M9.5 8l5 5M14.5 8l-5 5" : "M3 5h18v11H3ZM8 20h8M12 16v4M12 13V8M9.5 10.5 12 8l2.5 2.5"} />)}
      </BotonPantalla>
      </Etiquetado>
      <Etiquetado texto="Mano">
      <button
        type="button"
        onClick={alternarMano}
        aria-pressed={manoLevantada}
        aria-label="Levantar la mano"
        aria-keyshortcuts={ATAJOS.mano.aria}
        title={`${manoLevantada ? "Bajar la mano" : "Levantar la mano"} (${ATAJOS.mano.texto})`}
        className={`${claseBoton} ${manoLevantada ? "bg-[#fde68a] text-[#2b2833]" : "bg-sala-campo text-texto hover:bg-principal-suave"}`}
      >
        {icono(<path d="M18 11V6.5a1.5 1.5 0 0 0-3 0V11M15 10V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V13l-2.2-2.2a1.6 1.6 0 0 0-2.3 2.2l4.3 5.6A6 6 0 0 0 18 15v-4" />)}
      </button>
      </Etiquetado>
      <Etiquetado texto="Reacciones">
        {/* No cierra el menú: se puede reaccionar varias veces seguidas. */}
        <MenuMas
          className={claseBoton}
          nombre="Reacciones"
          icono={icono(<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" />)}
          opciones={[]}
        >
          <div role="group" aria-label="Reacciones" className="flex justify-between">
            {REACCIONES.map(({ emoji, nombre }) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Reaccionar: ${nombre}`}
                title={nombre}
                onClick={() => void participacion.enviar("reaccion", { emoji })}
                className="grid size-10 place-items-center rounded-xl text-2xl hover:bg-sala-campo"
              >
                {emoji}
              </button>
            ))}
          </div>
        </MenuMas>
      </Etiquetado>
      {/* En celular no cabe: está en «Más opciones». */}
      <Etiquetado texto={silenciado ? "Silenciado" : "Con sonido"} className="max-sm:hidden acostado:hidden">
      <button
        type="button"
        onClick={alternarSilencio}
        aria-label={silenciado ? "Activar el sonido de los demás" : "Silenciar a los demás"}
        title={silenciado ? "Activar el sonido de los demás" : "Silenciar a los demás"}
        className={`${claseBoton} max-sm:hidden acostado:hidden ${silenciado ? "bg-error-fondo text-error" : "bg-sala-campo text-texto hover:bg-principal-suave"}`}
      >
        {icono(<path d={silenciado ? RUTA_SIN_SONIDO : RUTA_SONIDO} />)}
      </button>

      </Etiquetado>
      <Etiquetado texto="Más">
      <MenuMas
        className={claseBoton}
        alerta={silenciado}
        opciones={[
          {
            texto: silenciado ? "Activar el sonido de los demás" : "Silenciar a los demás",
            ruta: silenciado ? RUTA_SIN_SONIDO : RUTA_SONIDO,
            soloCelular: true,
            alElegir: alternarSilencio,
          },
          {
            texto: "Elegir cámara y micrófono",
            ruta: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
            alElegir: (boton) => {
              iniciadorRef.current = boton;
              setVentana("dispositivos"); // abrir la ventana no pide permiso ni enciende nada
            },
          },
          {
            texto: "Atajos de teclado",
            ruta: "M3 6h18v12H3ZM7 10h.01M11 10h.01M15 10h.01M8 14h8",
            alElegir: (boton) => {
              iniciadorRef.current = boton;
              setVentana("atajos");
            },
          },
        ]}
      >
      </MenuMas>
      </Etiquetado>
      <span aria-hidden="true" className="h-7 w-px bg-borde acostado:hidden" />

      <Etiquetado texto="Salir">
      <Link to="/salas" state={{ aviso: AVISO_SALIDA }} aria-label="Salir de la sala" title="Salir de la sala" className={`${claseBoton} w-14 bg-[#dc2626] text-white no-underline shadow-sm hover:bg-[#b91c1c] sm:w-16 acostado:w-10`}>
        {icono(<path transform="rotate(135 12 12)" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />, 23)}
      </Link>
      </Etiquetado>
    </div>
  );

  return (
    // En computador la sala ocupa justo la pantalla. En celular se desplaza (Figma M07): video de alto fijo, panel con alto
    // suficiente para leer y la barra de controles pegada abajo (o a la derecha, si está en horizontal).
    <main id="contenido" tabIndex={-1} className="flex h-dvh min-h-0 flex-col bg-sala-fondo focus:outline-none max-lg:overflow-y-auto lg:overflow-hidden acostado:pr-[3.75rem]">
      <header className="relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-sala-tarjeta dark:bg-transparent dark:shadow-none px-3 py-2 shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-0 mx-3 mb-3 mt-3 sm:mx-4 sm:px-4">
        <Link to="/salas" state={{ aviso: AVISO_SALIDA }} aria-label="Volver a Mis salas" className="inline-flex size-11 items-center justify-center rounded-[14px] bg-sala-campo dark:bg-sala-tarjeta text-texto shadow-sm hover:bg-principal-suave">
          {ICONO_ATRAS}
        </Link>

        {sala ? (
          <>
            <div className="flex min-w-0 items-center gap-1">
              <h1 className="max-w-[45vw] truncate text-xl font-bold tracking-tight text-enlace sm:max-w-none">{sala.nombre}</h1>

              {sala.esAdministrador !== false && (
                <MenuAcciones
                  etiqueta={`Más acciones de la sala ${sala.nombre}`}
                  abrirHacia="derecha"
                  acciones={[
                    {
                      texto: "Cambiar nombre de sala",
                      icono: "editar",
                      alElegir: (boton) => {
                        iniciadorRef.current = boton;
                        setEditando(true);
                      },
                    },
                    {
                      texto: "Eliminar sala",
                      icono: "eliminar",
                      peligro: true,
                      alElegir: (boton) => {
                        iniciadorRef.current = boton;
                        setEliminando(true);
                      },
                    },
                  ]}
                />
              )}
            </div>

            <EstadoConexionSala estado={tiempoReal.estado} unida={tiempoReal.entrada !== null} />

            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-2xl bg-sala-campo dark:bg-sala-tarjeta p-1 text-xs font-semibold shadow-sm">
              <button
                type="button"
                className="inline-flex min-h-9 min-w-0 items-center gap-1.5 rounded-xl bg-principal-suave px-3 text-xs font-bold text-enlace transition-colors hover:bg-principal hover:text-white"
                aria-label={`Copiar ID de la sala ${sala.nombre}: ${sala.id}`}
                title="Copiar ID"
                onClick={() => void copiar()}
              >
                <span className="min-w-0 truncate font-mono tracking-wide"><span aria-hidden="true" className="font-sans">ID:</span> {sala.id}</span>
                <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15V6a2 2 0 0 1 2-2h9" />
                </svg>
              </button>
              <BotonCopiarEnlace etiqueta={`Copiar enlace de la sala ${sala.nombre}`} alPulsar={() => void copiarEnlace()} />
            </span>
          </>
        ) : (
          <h1 className="text-xl font-bold">Sala</h1>
        )}

        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle className="inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-sala-campo dark:bg-sala-tarjeta text-texto shadow-sm hover:bg-principal-suave" />
        </div>
      </header>

      {/* Antes de entrar todavía no hay pila de avisos (por ejemplo, al copiar el ID desde la sala de espera). */}
      {aviso && !tiempoReal.unida && (
        <p role="status" className="mx-auto mb-2 w-fit max-w-[calc(100%-1.5rem)] shrink-0 rounded-2xl bg-exito-fondo px-4 py-2 text-sm font-semibold text-exito">
          {aviso}
        </p>
      )}

      {cargando ? (
        centro(
          <p role="status" className="tarjeta w-full max-w-md">
            Conectando… Cargando tu sala…
            <EsperaServidor activo={cargando} className="mt-2" />
          </p>,
        )
      ) : error ? (
        centro(
          <div role="alert" className="w-full max-w-md">
            <p className="mb-4 rounded-lg bg-error-fondo p-4 font-medium text-error">{error}</p>

            <button type="button" className="btn-secundario" onClick={() => setIntento((i) => i + 1)}>
              Reintentar
            </button>
          </div>,
        )
      ) : sala ? (
        tiempoReal.errorUnirse ? (
          centro(
            <div role="alert" className="w-full max-w-md">
              <p className="mb-4 rounded-lg bg-error-fondo p-4 font-medium text-error">{tiempoReal.errorUnirse}</p>

              <button type="button" className="btn-secundario" onClick={tiempoReal.reintentar}>
                Reintentar
              </button>
            </div>,
          )
        ) : tiempoReal.entrada !== null && tiempoReal.entrada !== "dentro" ? (
          centro(<EstadoEntrada estado={tiempoReal.entrada} sala={sala.nombre} alReintentar={tiempoReal.reintentar} />)
        ) : !tiempoReal.unida ? (
          centro(
            <p role="status" className="tarjeta w-full max-w-md">
              Entrando a la sala…
            </p>,
          )
        ) : (
          <>
            <div className="relative flex flex-[1_0_auto] flex-col px-3 sm:px-4 lg:min-h-0 lg:flex-1 lg:flex-row lg:overflow-hidden lg:pb-4">
              {/* Tarjeta de los cuadros de video, con la barra de controles flotando abajo. */}
              <div className="relative flex min-w-0 flex-none lg:min-h-0 lg:flex-1">
                <div
                  className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-sala-tarjeta p-2 shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-1 dark:ring-white/5 sm:p-3 lg:pb-24 ${
                    // sitio para las flechas de página; con alguien en grande hay menos personas por página
                    personas.length > (hayDestacada ? 4 : 6) ? "max-lg:pb-[5.75rem]" : ""
                  }`}
                >
                  <AvisosSala
                    fijos={fijos}
                    // Las entradas y salidas ya las avisa la presencia de la sala.
                    avisos={[...avisosPropios, ...avisos, ...participacion.avisos, ...videollamada.avisos.filter((a) => a.tipo !== "entra" && a.tipo !== "sale")]}
                    errores={videollamada.remotos
                      .filter((r) => r.conexion === "error")
                      .map((r) => `No pudimos conectar el video con ${r.username}. Revisa tu internet.`)}
                  />
                  {/* En celular el alto es fijo: 290 px con hasta 4 personas y más si hay otra fila o alguien en grande. */}
                  <div className={`flex min-h-0 flex-col lg:h-auto lg:flex-1 ${hayDestacada && personas.length > 1 ? "h-[340px]" : personas.length > 4 ? "h-[400px]" : "h-[290px]"}`}>
                  <MosaicoPersonas
                    personas={personas}
                    miUid={miUid}
                    medios={mediosPropios}
                    remotos={videollamada.remotos}
                    enVideollamada={videollamada.estado === "dentro"}
                    alReintentar={videollamada.reconectar}
                    fijado={fijado}
                    alFijar={setFijado}
                    volumenes={volumenes}
                    manos={manos}
                    reacciones={participacion.reacciones}
                  />
                  </div>
                  <SonidoRemoto remotos={videollamada.remotos} silenciado={silenciado} volumenes={volumenes} />
                </div>

                <div className="absolute inset-x-0 hidden flex-col items-center bottom-[7px] lg:flex">
                  {barraControles}
                </div>
              </div>

              {/* Panel flotante a la derecha: dos pestañas, Chat y Participantes. En celular va debajo del video, con alto para
                  leer varios mensajes (mínimo 360 px); «scroll-mb» deja lo que recibe el foco por encima de la barra. */}
              <section
                id="panel-sala"
                aria-label="Chat y participantes"
                className={`flex min-h-0 flex-col overflow-hidden transition-[width,margin,padding,visibility] duration-300 ease-in-out max-lg:mt-3 max-lg:[&_*]:scroll-mb-24 acostado:[&_*]:scroll-mb-4 lg:-my-3 lg:flex-none lg:py-3 ${
                  panelVisible ? "visible flex-[1_0_max(22.5rem,min(30rem,100dvh-7rem))] acostado:flex-[1_0_calc(100dvh-1rem)] lg:-mr-3 lg:ml-1 lg:w-[calc(26rem+1.5rem)] lg:px-3" : "invisible max-lg:hidden lg:w-0"
                }`}
              >
                {/* El contenido conserva su ancho y se desliza: entra tirando hacia la izquierda y sale hacia la derecha. */}
                <div
                  className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-sala-tarjeta shadow-[0_8px_30px_rgba(80,50,160,0.1)] transition-transform duration-300 ease-in-out dark:ring-1 dark:ring-white/5 lg:w-[26rem] lg:flex-none lg:h-full ${
                    panelVisible ? "translate-x-0" : "lg:translate-x-full"
                  }`}
                >
                  <div role="tablist" aria-label="Chat y participantes" onKeyDown={alPulsarPestana} className="m-3.5 mb-1.5 flex shrink-0 gap-0.5 rounded-2xl bg-sala-campo p-1">
                    {(
                      [
                        ["chat", "Chat", botonChat],
                        ["personas", `Participantes · ${personas.length}`, botonPersonas],
                      ] as const
                    ).map(([clave, texto, ref]) => (
                      <button
                        key={clave}
                        ref={ref}
                        type="button"
                        role="tab"
                        id={`pestana-${clave}`}
                        aria-selected={pestana === clave}
                        aria-controls={`panel-${clave}`}
                        tabIndex={pestana === clave ? 0 : -1}
                        onClick={() => setPestana(clave)}
                        className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors duration-300 ${
                          pestana === clave ? "bg-principal text-white shadow-[0_2px_8px_rgba(109,63,224,0.35)]" : "text-suave hover:text-texto"
                        }`}
                      >
                        {clave === "personas" && <span aria-hidden="true" className="size-2 rounded-full bg-[#22c55e]" />}
                        {texto}
                        {clave === "chat" && sinLeer > 0 && (
                          <span className="rounded-full bg-principal px-2 py-0.5 text-xs text-white">
                            {sinLeer > 99 ? "99+" : sinLeer}
                            <span className="sr-only"> sin leer</span>
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Las dos secciones quedan una sobre otra: al cambiar, la que sale se desvanece y se desliza y la que entra aparece. */}
                  <div className="relative min-h-0 flex-1 overflow-hidden">
                    <div
                      role="tabpanel"
                      id="panel-chat"
                      aria-labelledby="pestana-chat"
                      className={`absolute inset-0 flex flex-col transition-[opacity,transform,visibility] duration-300 ease-in-out ${
                        pestana === "chat" ? "visible translate-x-0 opacity-100" : "invisible -translate-x-6 opacity-0"
                      }`}
                    >
                      {tiempoReal.cliente && (
                        <PanelChat
                          cliente={tiempoReal.cliente}
                          roomId={sala.id}
                          estado={tiempoReal.estado}
                          mensajes={mensajes}
                          historial={historial}
                          personas={personas}
                          miUid={miUid}
                          fijado={mensajeFijado}
                          soyAnfitrion={sala.esAdministrador === true}
                          alFijar={(mensajeId) => void fijarMensaje(mensajeId)}
                        />
                      )}
                    </div>

                    <div
                      role="tabpanel"
                      id="panel-personas"
                      aria-labelledby="pestana-personas"
                      className={`absolute inset-0 flex flex-col px-3.5 pb-3.5 pt-2 transition-[opacity,transform,visibility] duration-300 ease-in-out ${
                        pestana === "personas" ? "visible translate-x-0 opacity-100" : "invisible translate-x-6 opacity-0"
                      }`}
                    >
                      <ListaPersonas
                        encabezado={
                          moderacion && (
                            <PanelModeracion
                              moderacion={moderacion}
                              alResponder={(uid, aceptar) => void responderEntrada(uid, aceptar)}
                              alCambiarEspera={(activa) => void cambiarEspera(activa)}
                              alReadmitir={(uid) => void participacion.enviar("anfitrion:readmitir", { uid }).then((pudo) => pudo && enfocarControl())}
                            />
                          )
                        }
                        pie={
                          mostrarInvitacion && (
                            <div role="status" className="mx-1 mt-2 space-y-2 rounded-xl bg-sala-campo p-3 text-sm">
                              <p>Aún no hay nadie más. Toca el ID para copiarlo y compártelo para invitar.</p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void copiar()}
                                  aria-label={`Copiar ID de la sala: ${sala.id}`}
                                  title="Copiar ID"
                                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-principal-suave px-3 text-xs font-bold text-enlace hover:bg-principal hover:text-white"
                                >
                                  <span className="font-mono tracking-wide"><span aria-hidden="true" className="font-sans">ID:</span> {sala.id}</span>
                                  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="9" y="9" width="11" height="11" rx="2" />
                                    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
                                  </svg>
                                </button>
                                <BotonCopiarEnlace etiqueta="Copiar enlace de la sala" alPulsar={() => void copiarEnlace()} />
                              </div>
                            </div>
                          )
                        }
                        manos={manos}
                        accionesDe={accionesDe}
                        personas={personas}
                        miUid={miUid}
                        anfitrionUid={sala?.esAdministrador === true ? miUid : sala?.anfitrionUid}
                        soyAnfitrion={sala?.esAdministrador !== false}
                        medios={videollamada.estado === "dentro" ? mediosPropios : undefined}
                        remotos={videollamada.remotos}
                        enVideollamada={videollamada.estado === "dentro"}
                        volumenes={volumenes}
                        alCambiarVolumen={(uid, volumen) => setVolumenes((v) => ({ ...v, [uid]: volumen }))}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* En celular la barra queda pegada abajo. Al ser «sticky» ocupa su propio lugar al final (más 16 px de margen):
                  nada queda escondido detrás, aunque la barra cambie de alto. En horizontal va a la derecha, en el margen que le deja <main>. */}
              <div className="pointer-events-none sticky bottom-0 z-20 mt-4 flex shrink-0 justify-center pb-2 *:pointer-events-auto lg:hidden acostado:fixed acostado:inset-y-0 acostado:right-1.5 acostado:mt-0 acostado:items-center acostado:pb-0">
                {barraControles}
              </div>
            </div>
          </>
        )
      ) : null}

      {/* Permisos de cámara y micrófono: solo cuando ya estás dentro de la sala. */}
      {sala && tiempoReal.unida && !tiempoReal.errorUnirse && !eliminadaPorAnfitrion && (
        <>
          {medios.estado === "preguntando" && (
            <VentanaPedirPermiso key="pedir" alPermitir={() => void medios.pedir()} alOmitir={medios.omitir} />
          )}
          {medios.estado === "denegado" && verPasos && (
            <VentanaPermisoDenegado
              key="denegado"
              alReintentar={() => void medios.pedir()}
              alSeguir={() => setVerPasos(false)}
            />
          )}
        </>
      )}

      {sala && (
        <>
          {eliminadaPorAnfitrion && (
            <AvisoSalaEliminada nombre={sala.nombre} alIrAMisSalas={() => navegar("/salas", { replace: true })} />
          )}

          {porExpulsar && (
            <ModalExpulsar
              nombre={porExpulsar.username}
              iniciadorRef={iniciadorRef}
              alCerrar={() => setPorExpulsar(null)}
              alConfirmar={() => participacion.enviar("anfitrion:expulsar", { uid: porExpulsar.uid })}
            />
          )}
          {ventana === "dispositivos" && <ModalDispositivos
              medios={medios}
              iniciadorRef={iniciadorRef}
              alCerrar={() => setVentana(null)}
              alPermitir={() => {
                setVentana(null);
                activarMedios();
              }}
            />}
          {eligiendoPantalla && (
            <ModalElegirPantalla
              iniciadorRef={iniciadorRef}
              alCerrar={() => setEligiendoPantalla(false)}
              alContinuar={() => {
                sessionStorage.setItem("pantallaExplicada", "1");
                setEligiendoPantalla(false);
                void videollamada.compartirPantalla();
              }}
            />
          )}
          {ventana === "atajos" && <ModalAtajos iniciadorRef={iniciadorRef} alCerrar={() => setVentana(null)} />}

          {eliminando && (
            <ModalEliminarSala
              sala={sala}
              iniciadorRef={iniciadorRef}
              alCerrar={() => setEliminando(false)}
              alEliminada={(alcance) =>
                navegar("/salas", {
                  replace: true,
                  state: { aviso: alcance === "mi" ? `Sala «${sala.nombre}» oculta de tu lista. Su chat se conserva.` : `Sala «${sala.nombre}» eliminada` },
                })
              }
            />
          )}

          {editando && (
            <ModalEditarSala
              sala={sala}
              iniciadorRef={iniciadorRef}
              alCerrar={() => setEditando(false)}
              alGuardada={(actualizada) => {
                setSala((actual) => (actual ? { ...actual, nombre: actualizada.nombre } : actual));
                avisar(`Sala actualizada: «${actualizada.nombre}»`);
                setEditando(false);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
