import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import { ModalAccesible } from "../components/ModalAccesible";
import { ListaPersonas } from "../components/sala/ListaPersonas";
import { MosaicoPersonas } from "../components/sala/MosaicoPersonas";
import { ThemeToggle } from "../components/ThemeToggle";
import type { Persona } from "../tipos";

const NOMBRES_DEMO = [
  "Alba Ríos",
  "Mateo",
  "Valentina Cruz",
  "Juan Pérez",
  "María López",
  "Pablo Díaz",
  "Sofía Mora",
  "Andrés Ruiz",
  "Laura Gil",
  "Diego Luna",
  "Lucía Vega",
  "Elena Soto",
  "Nicolás Cruz",
];

const PERSONAS_DEMO: Persona[] = NOMBRES_DEMO.map((username, indice) => ({
  uid: `demo-${indice + 1}`,
  username,
  avatar: indice % 6,
}));

const OPCIONES_ESTADO = [
  { value: "normal", label: "Vista normal" },
  { value: "permiso", label: "Pidiendo permisos" },
  { value: "cargando", label: "Encendiendo cámara" },
  { value: "denegado", label: "Permiso denegado" },
  { value: "chat", label: "Seguir solo con el chat" },
  { value: "error", label: "Error de conexión de video" },
] as const;

type EstadoDemo = (typeof OPCIONES_ESTADO)[number]["value"];

function esEstadoDemo(valor: string): valor is EstadoDemo {
  return OPCIONES_ESTADO.some((opcion) => opcion.value === valor);
}

export function DemoEstadosMedia() {
  const [parametros] = useSearchParams();
  const [estado, setEstado] = useState<EstadoDemo>(() => {
    const inicial = parametros.get("estado") ?? "";
    return esEstadoDemo(inicial) ? inicial : "normal";
  });
  const [panel, setPanel] = useState<"chat" | "participantes">("chat");
  const [verTodas, setVerTodas] = useState(false);
  const iniciadorRef = useRef<HTMLButtonElement>(null);
  const participantesRef = useRef<HTMLButtonElement>(null);
  const miUid = PERSONAS_DEMO[0].uid;

  function alCambiarEstado(valor: string) {
    if (!esEstadoDemo(valor)) return;
    setEstado(valor);
    if (valor === "chat") setPanel("chat");
  }

  return (
    <>
      <main className="min-h-dvh bg-sala-fondo p-3 text-texto sm:p-5">
        <div className="mx-auto flex min-h-[calc(100dvh-1.5rem)] w-full max-w-7xl flex-col gap-4 sm:min-h-[calc(100dvh-2.5rem)]">
          <header className="flex flex-wrap items-center gap-3 rounded-2xl bg-sala-tarjeta p-4 shadow-sm dark:ring-1 dark:ring-white/10">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold tracking-tight text-enlace sm:text-2xl">Estados de cámara y micrófono</h1>
              <p className="mt-1 text-sm text-suave">Demostración local: no solicita hardware ni se conecta al backend.</p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label htmlFor="estado-media-demo" className="sr-only">
                Estado de demostración
              </label>
              <select
                id="estado-media-demo"
                value={estado}
                onChange={(evento) => alCambiarEstado(evento.target.value)}
                className="campo min-w-0 flex-1 sm:w-56 sm:flex-none"
              >
                {OPCIONES_ESTADO.map((opcion) => (
                  <option key={opcion.value} value={opcion.value}>
                    {opcion.label}
                  </option>
                ))}
              </select>
              <button
                ref={iniciadorRef}
                type="button"
                onClick={() => setEstado("permiso")}
                className="btn-secundario shrink-0 px-3 sm:px-4"
              >
                Probar permisos
              </button>
              <ThemeToggle className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-sala-campo text-texto hover:bg-principal-suave" />
            </div>
          </header>

          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label="Vista de la sala de demostración" className="relative flex min-h-[22rem] min-w-0 overflow-hidden rounded-2xl bg-sala-tarjeta p-2 shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-1 dark:ring-white/5 sm:min-h-[27rem] lg:min-h-0">
              <MosaicoPersonas personas={PERSONAS_DEMO} miUid={miUid} />

              {estado === "cargando" && (
                <ul role="status" aria-label="Conexión de video simulada" className="barra-fina absolute inset-2 grid grid-cols-2 content-center gap-2 overflow-y-auto rounded-xl bg-sala-tarjeta/95 p-2 sm:inset-3 sm:gap-3 sm:p-3">
                  {PERSONAS_DEMO.map((persona, indice) => (
                    <li key={persona.uid} className="relative grid min-h-32 place-items-center rounded-xl border border-borde bg-principal-suave p-2 text-center sm:min-h-40 sm:p-4">
                      <div className="flex flex-col items-center gap-2">
                        <span aria-hidden="true" className="size-6 animate-spin rounded-full border-2 border-principal/25 border-t-principal" />
                        <p className="text-xs font-semibold text-texto sm:text-sm">
                          {indice === 0 ? "Encendiendo tu cámara…" : "Conectando…"}
                        </p>
                      </div>
                      <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-md bg-[#201b34]/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {persona.username}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {estado === "error" && (
                <div className="absolute inset-2 flex items-center justify-center rounded-xl bg-sala-tarjeta/90 p-3 sm:inset-3 sm:p-5">
                  <div role="alert" className="w-full max-w-sm rounded-2xl border border-error/30 bg-error-fondo p-4 text-center shadow-lg sm:p-6">
                    <span aria-hidden="true" className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-error/10 text-xl font-bold text-error">
                      !
                    </span>
                    <h2 className="font-bold text-error">No pudimos mostrar el video</h2>
                    <p className="mt-1 text-sm text-texto">Revisa la conexión e inténtalo de nuevo. Este error es una vista de demostración.</p>
                    <button type="button" onClick={() => setEstado("cargando")} className="btn-secundario mt-4">
                      Reintentar
                    </button>
                  </div>
                </div>
              )}

              {estado === "chat" && (
                <div role="status" className="absolute inset-x-3 top-3 rounded-xl border border-error/20 bg-error-fondo px-3 py-2 text-sm text-error shadow-sm sm:inset-x-5 sm:top-5 sm:px-4">
                  La cámara y el micrófono están bloqueados. Puedes continuar con el chat.
                </div>
              )}

              <p className="pointer-events-none absolute bottom-3 left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-full bg-sala-tarjeta/90 px-3 py-1 text-center text-[11px] font-medium text-suave shadow-sm">
                Solo demostración visual · sin cámara, micrófono ni servicios
              </p>
            </section>

            <aside aria-label="Chat y participantes de demostración" className="flex min-h-64 min-w-0 flex-col overflow-hidden rounded-2xl bg-sala-tarjeta shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-1 dark:ring-white/5 lg:min-h-0">
              <div role="group" aria-label="Vistas de la sala" className="m-3 mb-2 flex shrink-0 gap-1 rounded-xl bg-sala-campo p-1">
                <button
                  type="button"
                  aria-pressed={panel === "chat"}
                  onClick={() => setPanel("chat")}
                  className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-bold transition-colors ${panel === "chat" ? "bg-principal text-white shadow-sm" : "text-suave hover:text-texto"}`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  aria-pressed={panel === "participantes"}
                  onClick={() => setPanel("participantes")}
                  className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-bold transition-colors ${panel === "participantes" ? "bg-principal text-white shadow-sm" : "text-suave hover:text-texto"}`}
                >
                  Participantes · {PERSONAS_DEMO.length}
                </button>
              </div>

              {panel === "chat" ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <h2 className="sr-only">Chat · demostración</h2>
                  <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
                    <p className="rounded-xl bg-sala-campo p-3 text-sm text-texto">Hola, el chat sigue disponible aunque no haya acceso a cámara o micrófono.</p>
                    <p className="mt-auto text-xs text-suave">Vista simulada: la mensajería real no está conectada.</p>
                  </div>
                  <div className="shrink-0 border-t border-borde p-3">
                    <input aria-label="Campo de chat de demostración" disabled placeholder="Chat de demostración" className="campo opacity-70" />
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col p-3 pt-1">
                  <p className="mb-2 shrink-0 px-1 text-xs font-bold uppercase tracking-wider text-suave">En línea · {PERSONAS_DEMO.length}</p>
                  <ul aria-label="Vista previa de participantes" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                    {PERSONAS_DEMO.slice(0, 3).map((persona) => (
                      <li key={persona.uid} className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-2">
                        <Avatar nombre={persona.username} color={persona.avatar} tam={34} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{persona.username}</span>
                        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-exito" />
                      </li>
                    ))}
                  </ul>
                  {PERSONAS_DEMO.length > 3 && (
                    <p className="px-2 py-1 text-xs text-suave">
                      +{PERSONAS_DEMO.length - 3} {PERSONAS_DEMO.length - 3 === 1 ? "persona más" : "personas más"}
                    </p>
                  )}
                  <button
                    ref={participantesRef}
                    type="button"
                    onClick={() => setVerTodas(true)}
                    className="btn-secundario mt-2 w-full"
                  >
                    Ver todos los participantes
                  </button>
                </div>
              )}
            </aside>
          </div>
        </div>
      </main>

      {estado === "permiso" && (
        <ModalAccesible
          titulo="Permite el acceso a tu cámara y micrófono"
          descripcion="El navegador normalmente solicita estos permisos. En esta demostración no se accede a ningún dispositivo."
          alCerrar={() => setEstado("normal")}
          iniciadorRef={iniciadorRef}
        >
          <div className="mb-5 rounded-xl bg-principal-suave p-3 text-sm text-texto">
            Simula la solicitud del navegador para revisar el diseño; no aparecerá un diálogo real del sistema.
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEstado("denegado")} className="btn-secundario">
              Bloquear (simulado)
            </button>
            <button type="button" data-foco-inicial onClick={() => setEstado("cargando")} className="btn-principal">
              Permitir (simulado)
            </button>
          </div>
        </ModalAccesible>
      )}

      {estado === "denegado" && (
        <ModalAccesible
          titulo="No pudimos usar tu cámara ni tu micrófono"
          descripcion="Revisa los permisos del sitio en el navegador; estos pasos son solo una guía visual."
          alCerrar={() => setEstado("normal")}
          iniciadorRef={iniciadorRef}
        >
          <ol className="mb-5 space-y-3 text-sm">
            {["Abre los permisos del sitio junto a la dirección del navegador.", "Permite el uso de cámara y micrófono.", "Vuelve a esta sala e inténtalo de nuevo."].map((paso, indice) => (
              <li key={paso} className="flex items-start gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-principal text-xs font-bold text-white">{indice + 1}</span>
                <span className="pt-0.5">{paso}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setEstado("chat");
                setPanel("chat");
              }}
              className="btn-secundario"
            >
              Seguir solo con el chat
            </button>
            <button type="button" data-foco-inicial onClick={() => setEstado("cargando")} className="btn-principal">
              Ya lo activé, reintentar
            </button>
          </div>
        </ModalAccesible>
      )}

      {verTodas && (
        <ModalAccesible
          titulo={`Todos en la sala · ${PERSONAS_DEMO.length}`}
          descripcion="Busca por nombre. La lista se desplaza dentro de esta ventana."
          alCerrar={() => setVerTodas(false)}
          iniciadorRef={participantesRef}
        >
          <div className="h-[50dvh] min-h-40 max-h-80">
            <ListaPersonas personas={PERSONAS_DEMO} miUid={miUid} anfitrionUid={miUid} soyAnfitrion />
          </div>
        </ModalAccesible>
      )}
    </>
  );
}
