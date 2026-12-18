import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {Link,useLocation,useNavigate} from "react-router-dom";
import {ApiError,apiFetch} from "../api";
import { colorAvatar } from "../components/Avatar";
import { Campo } from "../components/Campo";
import { IconoError } from "../components/IconoError";
import { MenuAcciones } from "../components/MenuAcciones";
import { ModalAccesible } from "../components/ModalAccesible";
import { ModalEditarSala } from "../components/sala/ModalEditarSala";
import { ModalEliminarSala } from "../components/sala/ModalEliminarSala";
import { useTitulo } from "../hooks/useTitulo";
import type { MensajeFijado } from "../tipos";
import { EsperaServidor } from "../components/EsperaServidor";
import { enlaceDeSala, formatearCodigoSala, tieneEspaciosSobrantes, validarCodigoSala } from "../validacionSala";

export type SalaPropia = {
  id: string;
  nombre: string;
  creadaEn?: string;
  esAdministrador?: boolean;
  anfitrionUid?: string;
  mensajeFijado?: MensajeFijado;
};

const MAX_NOMBRE = 50;

const errorConexion =
  "No pudimos cargar tus salas. Revisa tu conexión e inténtalo de nuevo.";

// Hash simple del ID: la misma sala conserva su color en cada visita.
function colorSala(id: string) {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return colorAvatar(n);
}

function esAbort(error: unknown) {
  return (
    error instanceof Error &&
    error.name === "AbortError"
  );
}

export function MisSalas() {
  useTitulo("Mis salas");

  const navegar = useNavigate();

  const ubicacion = useLocation();

  const [salas, setSalas] =
    useState<SalaPropia[]>([]);

  const [cargando, setCargando] =
    useState(true);

  const [errorCarga, setErrorCarga] =
    useState("");

  const [reintento, setReintento] =
    useState(0);

  const [modal, setModal] =
    useState(false);

  const [nombre, setNombre] =
    useState("");

  const [errorNombre, setErrorNombre] =
    useState("");

  const [errorCrear, setErrorCrear] =
    useState("");

  const [creando, setCreando] =
    useState(false);

  // Avisos de la pantalla: ID copiado, sala actualizada y, si vienes de eliminar una sala dentro de ella, «Sala eliminada».
  const [aviso, setAviso] = useState("");
  // El aviso que llega con la navegación se escribe un momento después de cargar: así el lector de pantalla lo anuncia.
  const [avisoDeLlegada] = useState(() => (ubicacion.state as { aviso?: string } | null)?.aviso ?? "");
  useEffect(() => {
    if (!avisoDeLlegada) return;
    const temporizador = setTimeout(() => setAviso(avisoDeLlegada), 600);
    return () => clearTimeout(temporizador);
  }, [avisoDeLlegada]);

  const [codigo, setCodigo] =
    useState("");

  const [errorCodigo, setErrorCodigo] =
    useState("");

  const [uniendo, setUniendo] =
    useState(false);

  const codigoRef =
    useRef<HTMLInputElement>(null);

  // Acción del menú ⋯ de una tarjeta (US-07): editar o eliminar, con la sala elegida.
  const [accion, setAccion] =
    useState<{ tipo: "editar" | "eliminar"; sala: SalaPropia } | null>(null);

  // Botón de tres puntos que abrió la ventana: al cerrarla, el foco vuelve a él.
  const iniciadorRef =
    useRef<HTMLButtonElement | null>(null);

  function abrirAccion(
    tipo: "editar" | "eliminar",
    sala: SalaPropia,
    boton: HTMLButtonElement | null
  ) {
    iniciadorRef.current = boton;
    setAccion({ tipo, sala });
  }

  const abrirRef =
    useRef<HTMLButtonElement>(null);

  const entradaRef =
    useRef<HTMLInputElement>(null);

  const cerrarModal = useCallback(() => {
    if (!creando) {
      setModal(false);
      setNombre("");
      setErrorNombre("");
      setErrorCrear("");
    }
  }, [creando]);

  // Los avisos verdes (ID copiado, sala actualizada o eliminada) se van solos a los 3 segundos.
  useEffect(() => {
    if (!aviso) return;
    const temporizador = setTimeout(() => setAviso(""), 3000);
    return () => clearTimeout(temporizador);
  }, [aviso]);

  // El aviso que llegó con la navegación se muestra una vez; al recargar ya no vuelve a salir.
  useEffect(() => {
    if ((ubicacion.state as { aviso?: string } | null)?.aviso) {
      window.history.replaceState({}, "");
    }
  }, [ubicacion.state]);

  useEffect(() => {
    const control = new AbortController();

    setCargando(true);
    setErrorCarga("");

    apiFetch<
      SalaPropia[] | { salas: SalaPropia[] }
    >(
      "/api/v1/rooms",
      {
        signal: control.signal,
      }
    )
      .then((respuesta) => {
        const listado = Array.isArray(respuesta)
          ? respuesta
          : respuesta?.salas;

        if (!Array.isArray(listado)) {
          throw new Error(
            "Respuesta inválida de la API de salas."
          );
        }

        setSalas(listado);
      })
      .catch((e: unknown) => {
        if (
          !control.signal.aborted &&
          !esAbort(e)
        ) {
          setErrorCarga(errorConexion);
        }
      })
      .finally(() => {
        if (!control.signal.aborted) {
          setCargando(false);
        }
      });

    return () => control.abort();
  }, [reintento]);

  async function crear(evento: FormEvent) {
    evento.preventDefault();

    if (creando) return;

    const limpio = nombre.trim();

    if (
      limpio.length < 1 ||
      limpio.length > MAX_NOMBRE
    ) {
      setErrorNombre(
        "Escribe un nombre de 1 a 50 caracteres."
      );

      entradaRef.current?.focus();
      return;
    }

    setCreando(true);
    setErrorNombre("");
    setErrorCrear("");

    try {
      const sala = await apiFetch<SalaPropia>(
        "/api/v1/rooms",
        {
          method: "POST",
          body: {
            nombre: limpio,
          },
        }
      );

      if (
        typeof sala.id !== "string" ||
        !sala.id
      ) {
        throw new Error(
          "No se recibió el ID de la sala."
        );
      }

      setSalas((actuales) => [
        sala,
        ...actuales,
      ]);

      setModal(false);

      navegar(
        `/salas/${encodeURIComponent(sala.id)}`,
        {
          state: {
            salaCreada: true,
            sala,
          },
        }
      );
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === "VALIDATION" &&
        error.fields?.nombre
      ) {
        setErrorNombre(
          error.fields.nombre
        );
      } else if (
        error instanceof ApiError &&
        error.code === "PROFILE_INCOMPLETE"
      ) {
        setErrorCrear(
          "Debes elegir tu nombre de usuario para crear salas."
        );
      } else {
        setErrorCrear(
          "No pudimos crear la sala. Inténtalo de nuevo."
        );
      }
    } finally {
      setCreando(false);
    }
  }

  // US-08: unirse a una sala con su código. El texto se limpia (espacios, mayúsculas) antes de pedirla a la API.
  async function unirse(evento: FormEvent) {
    evento.preventDefault();

    if (uniendo) return;

    const resultado = validarCodigoSala(codigo);

    if (!resultado.ok) {
      setErrorCodigo(resultado.error);
      codigoRef.current?.focus();
      return;
    }

    setUniendo(true);
    setErrorCodigo("");

    try {
      const sala = await apiFetch<SalaPropia>(
        `/api/v1/rooms/${encodeURIComponent(resultado.id)}`
      );

      navegar(
        `/salas/${encodeURIComponent(sala.id)}`,
        {
          state: {
            sala,
          },
        }
      );
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "ROOM_NOT_FOUND" ||
          error.status === 404)
      ) {
        setErrorCodigo(
          "Sala no encontrada. Revisa el código."
        );
      } else {
        setErrorCodigo(
          "No pudimos unirte a la sala. Revisa tu conexión e inténtalo de nuevo."
        );
      }

      codigoRef.current?.focus();
    } finally {
      setUniendo(false);
    }
  }

  async function copiarEnlace(id: string) {
    try {
      await navigator.clipboard.writeText(enlaceDeSala(id));
      setAviso("Enlace copiado. Quien lo abra entra directo a la sala.");
    } catch {
      setAviso("No pudimos copiar el enlace. Inténtalo de nuevo.");
    }
  }

  async function copiar(id: string) {
    try {
      await navigator.clipboard.writeText(id);

      setAviso(
        `ID copiado: ${id}`
      );
    } catch {
      setAviso(
        "No pudimos copiar el ID. Inténtalo de nuevo."
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <h1 className="sr-only">Mis salas</h1>

      {/* Una sola fila, como en el prototipo: crear una sala o unirse con un código. */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start">
        <button
          ref={abrirRef}
          className="btn-principal min-h-14 w-full rounded-2xl text-lg shadow-[0_6px_18px_rgba(109,63,224,0.3)] sm:w-72 sm:shrink-0"
          type="button"
          onClick={() => {
            setModal(true);
            setErrorNombre("");
            setErrorCrear("");
          }}
        >
          <span aria-hidden="true">
            +
          </span>{" "}
          Nueva sala
        </button>

        <form
          noValidate
          aria-label="Unirme a una sala"
          className="min-w-0 flex-1"
          onSubmit={(e) =>
            void unirse(e)
          }
        >
          <label
            htmlFor="codigo-sala"
            className="sr-only"
          >
            Código de la sala
          </label>

          <div
            className={`flex items-center gap-2 rounded-2xl border-[1.5px] bg-sala-tarjeta p-1.5 pl-4 shadow-[0_2px_10px_rgba(80,50,160,0.1)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-enlace ${
              errorCodigo
                ? "border-error"
                : "border-transparent dark:border-white/10"
            }`}
          >
            <input
              id="codigo-sala"
              ref={codigoRef}
              type="text"
              className="campo-envuelto min-h-11 min-w-0 flex-1 bg-transparent text-texto placeholder:text-suave"
              placeholder="Introduce un código"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={uniendo}
              value={codigo}
              aria-required="true"
              aria-invalid={errorCodigo ? true : undefined}
              aria-describedby="codigo-sala-ayuda"
              onChange={(e) => {
                setCodigo(formatearCodigoSala(e.target.value));
                setErrorCodigo("");
              }}
            />

            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-principal-suave px-5 font-bold text-enlace transition-colors hover:bg-principal hover:text-white disabled:opacity-60"
              disabled={uniendo}
            >
              {uniendo
                ? "Uniéndome…"
                : "Unirme"}
            </button>
          </div>

          {errorCodigo ? (
            <p
              id="codigo-sala-ayuda"
              className="mt-1 flex items-start gap-1.5 text-sm font-medium text-error"
            >
              <IconoError />
              <span>{errorCodigo}</span>
            </p>
          ) : (
            <p
              id="codigo-sala-ayuda"
              className="mt-1 text-sm text-suave"
            >
              {tieneEspaciosSobrantes(codigo)
                ? "Quitamos los espacios al inicio y al final del código."
                : "Te lo comparte quien creó la sala. El guion se pone solo."}
            </p>
          )}
        </form>
      </div>

      <EsperaServidor activo={uniendo} className="-mt-3 mb-4" />

      <div role="status" aria-live="polite">
        {aviso && (
          <p
            className="mb-4 flex min-w-0 items-start gap-2 rounded-2xl border border-exito/20 bg-exito-fondo px-4 py-3 text-sm font-medium text-exito shadow-sm"
          >
            <span aria-hidden="true" className="shrink-0">
              ✓
            </span>
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{aviso}</span>
          </p>
        )}
      </div>

      {cargando ? (
        <div
          role="status"
          aria-live="polite"
        >
          <p className="mb-4 font-semibold text-suave">
            ◌ Conectando… Cargando tus salas…
          </p>
          <EsperaServidor activo={cargando} className="-mt-2 mb-4" />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="rounded-2xl bg-sala-tarjeta shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-1 dark:ring-white/5 animate-pulse space-y-3 p-5"
              >
                <div className="h-4 w-2/3 rounded bg-borde" />
                <div className="h-4 w-1/3 rounded bg-borde" />
                <div className="h-4 w-1/2 rounded bg-borde" />
                <div className="h-10 w-24 rounded bg-borde" />
              </div>
            ))}
          </div>
        </div>
      ) : errorCarga ? (
        <div role="alert">
          <p className="mb-4 rounded-lg bg-red-100 p-4 font-medium text-red-800 dark:bg-red-950 dark:text-red-200">
            {errorCarga}
          </p>

          <button
            type="button"
            className="btn-secundario"
            onClick={() =>
              setReintento((v) => v + 1)
            }
          >
            Reintentar
          </button>
        </div>
      ) : salas.length === 0 ? (
        <section
          aria-labelledby="sin-salas"
          className="rounded-2xl border-2 border-dashed border-separador px-5 py-12 text-center"
        >
          <h2
            id="sin-salas"
            className="mb-2 text-lg font-bold"
          >
            Aún no tienes salas
          </h2>

          <p className="mx-auto max-w-lg text-suave">
            Crea una sala para estudiar con tu grupo.
            Aparecerá aquí con su ID para que lo compartas.
          </p>
        </section>
      ) : (
        <>
        <h2 className="mb-4 mt-2 text-lg font-bold">
          Tus salas
        </h2>

        <ul
          aria-label="Salas que creaste"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {salas.map((sala) => {
            const color = colorSala(sala.id);
            const anfitrion = sala.esAdministrador !== false;
            return (
              <li
                key={sala.id}
                className="rounded-2xl bg-sala-tarjeta shadow-[0_8px_30px_rgba(80,50,160,0.1)] dark:ring-1 dark:ring-white/5 min-w-0 overflow-hidden"
              >
                {/* Encabezado de color con el nombre y el ID; el menú ⋯ va arriba a la derecha. */}
                <div
                  className="relative px-5 py-4 text-white"
                  style={{ background: color }}
                >
                  <h2 className="break-words pr-10 text-lg font-bold">
                    {sala.nombre}
                  </h2>

                  <p className="font-mono text-sm tracking-wide">
                    {sala.id}
                  </p>

                  {anfitrion && (
                    <MenuAcciones
                      sobreColor
                      className="absolute right-1 top-1"
                      etiqueta={`Más acciones de la sala ${sala.nombre}`}
                      acciones={[
                        {
                          texto: "Cambiar nombre de sala",
                          icono: "editar",
                          alElegir: (boton) =>
                            abrirAccion("editar", sala, boton),
                        },
                        {
                          texto: "Eliminar sala",
                          icono: "eliminar",
                          peligro: true,
                          alElegir: (boton) =>
                            abrirAccion("eliminar", sala, boton),
                        },
                      ]}
                    />
                  )}
                </div>

                <p
                  className={`px-5 pt-4 font-bold ${
                    anfitrion ? "text-[#2563eb] dark:text-[#7aa7ff]" : "text-suave"
                  }`}
                >
                  {anfitrion ? "Anfitrión" : "Invitado"}
                </p>

                <div className="flex items-center justify-between px-4 pb-5 pt-3">
                  <Link
                    className="inline-flex min-h-11 items-center gap-2 rounded-[14px] bg-principal-suave px-5 font-bold text-enlace no-underline transition-colors hover:bg-principal hover:text-white"
                    to={`/salas/${encodeURIComponent(sala.id)}`}
                    aria-label={`Entrar a la sala ${sala.nombre}`}
                  >
                    Entrar
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </Link>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-bold text-enlace no-underline transition-colors hover:bg-principal-suave"
                      aria-label={`Copiar ID de ${sala.nombre}`}
                      onClick={() => void copiar(sala.id)}
                    >
                      Copiar ID
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <path d="M5 15V6a2 2 0 0 1 2-2h9" />
                      </svg>
                    </button>

                    {/* Solo el ícono; el nombre sale al acercar el mouse (title) y lo lee el lector de pantalla (aria-label). */}
                    <button
                      type="button"
                      className="inline-flex size-11 items-center justify-center rounded-xl text-enlace transition-colors hover:bg-principal-suave"
                      aria-label={`Copiar enlace de ${sala.nombre}`}
                      title="Copiar enlace"
                      onClick={() => void copiarEnlace(sala.id)}
                    >
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
                      </svg>
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}

      {modal && (
        <ModalAccesible
          titulo="Nueva sala"
          descripcion="Escribe un nombre para que tu grupo la reconozca."
          alCerrar={cerrarModal}
          ocupado={creando}
          iniciadorRef={abrirRef}
        >
          <form
            noValidate
            onSubmit={(e) =>
              void crear(e)
            }
          >
            <Campo
              id="nombre-sala"
              inputRef={entradaRef}
              data-foco-inicial
              etiqueta="Nombre de la sala"
              requerido
              value={nombre}
              maxLength={51}
              onChange={(e) => {
                setNombre(e.target.value);
                setErrorNombre("");
                setErrorCrear("");
              }}
              ayuda={`Hasta 50 caracteres · ${nombre.length}/50`}
              error={errorNombre}
            />

            {errorCrear && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-red-100 p-3 text-red-800 dark:bg-red-950 dark:text-red-200"
              >
                {errorCrear}
              </p>
            )}

            <EsperaServidor activo={creando} className="mt-3" />

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-secundario"
                disabled={creando}
                onClick={cerrarModal}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="btn-principal disabled:opacity-60"
                disabled={creando}
              >
                {creando
                  ? "Creando sala…"
                  : "Crear sala"}
              </button>
            </div>
          </form>
        </ModalAccesible>
      )}

      {accion?.tipo === "eliminar" && (
        <ModalEliminarSala
          sala={accion.sala}
          iniciadorRef={iniciadorRef}
          alCerrar={() => setAccion(null)}
          alEliminada={(alcance) => {
            setSalas((actuales) =>
              actuales.filter((s) => s.id !== accion.sala.id)
            );
            setAviso(
              alcance === "mi"
                ? `Sala «${accion.sala.nombre}» oculta de tu lista. Su chat se conserva.`
                : `Sala «${accion.sala.nombre}» eliminada`
            );
            setAccion(null);
          }}
        />
      )}

      {accion?.tipo === "editar" && (
        <ModalEditarSala
          sala={accion.sala}
          iniciadorRef={iniciadorRef}
          alCerrar={() => setAccion(null)}
          alGuardada={(actualizada) => {
            setSalas((actuales) =>
              actuales.map((s) =>
                s.id === actualizada.id
                  ? { ...s, nombre: actualizada.nombre }
                  : s
              )
            );
            setAviso(`Sala actualizada: «${actualizada.nombre}»`);
            setAccion(null);
          }}
        />
      )}
    </div>
  );
}
