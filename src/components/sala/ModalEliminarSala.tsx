import { useState, type RefObject } from "react";
import { ApiError, apiFetch } from "../../api";
import { ModalAccesible } from "../ModalAccesible";

interface Props {
  sala: { id: string; nombre: string };
  // Botón que abrió la ventana: al cerrarla sin eliminar, el foco vuelve a él.
  iniciadorRef: RefObject<HTMLButtonElement | null>;
  alCerrar: () => void;
  // «todos»: se borró la sala y su chat. «mi»: solo se quitó de mi lista; el chat sigue para el grupo.
  alEliminada: (alcance: "todos" | "mi") => void;
}

// Quitar una sala (US-07). Dos opciones: ocultarla solo para mí (el historial del chat se conserva para el grupo) o
// eliminarla para todos (no se puede deshacer). Solo lo puede hacer el anfitrión; la API responde 403 a cualquier otra persona.
export function ModalEliminarSala({ sala, iniciadorRef, alCerrar, alEliminada }: Props) {
  const [haciendo, setHaciendo] = useState<"todos" | "mi" | null>(null);
  const [error, setError] = useState("");
  const eliminando = haciendo !== null;

  async function quitar(alcance: "todos" | "mi") {
    if (eliminando) return;
    setHaciendo(alcance);
    setError("");
    try {
      await apiFetch<null>(`/api/v1/rooms/${encodeURIComponent(sala.id)}?alcance=${alcance}`, { method: "DELETE" });
      alEliminada(alcance);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.code === "ROOM_NOT_FOUND")) {
        alEliminada(alcance); // ya no existía: el resultado es el mismo que se buscaba
        return;
      }
      if (e instanceof ApiError && (e.status === 403 || e.code === "FORBIDDEN")) {
        setError("Solo el anfitrión puede eliminar la sala.");
      } else {
        setError("No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo.");
      }
      setHaciendo(null);
    }
  }

  return (
    <ModalAccesible
      titulo={`¿Qué hacemos con la sala «${sala.nombre}»?`}
      descripcion="Puedes quitarla solo de tu lista y conservar el chat para tu grupo, o eliminarla para todos."
      alCerrar={alCerrar}
      ocupado={eliminando}
      iniciadorRef={iniciadorRef}
    >
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-error-fondo p-3 font-medium text-error">
          {error}
        </p>
      )}

      <div className="space-y-3">
        <div className="rounded-xl bg-sala-campo p-3">
          <p className="mb-2 text-sm">
            <b>Ocultar para mí:</b> desaparece de Mis salas, pero la sala, su enlace y el historial del chat siguen para quien ya los tiene.
          </p>
          <button type="button" className="btn-principal w-full disabled:opacity-60" disabled={eliminando} onClick={() => void quitar("mi")}>
            {haciendo === "mi" ? "Ocultando…" : "Ocultar para mí"}
          </button>
        </div>

        <div className="rounded-xl bg-error-fondo p-3">
          <p className="mb-2 text-sm">
            <b>Eliminar para todos:</b> se borran la sala y todo su chat. Quien esté conectado recibirá un aviso. No se puede deshacer.
          </p>
          <button
            type="button"
            className="btn-principal w-full border-[#b3261e] bg-[#b3261e] disabled:opacity-60"
            disabled={eliminando}
            onClick={() => void quitar("todos")}
          >
            {haciendo === "todos" ? "Eliminando…" : "Eliminar para todos"}
          </button>
        </div>

        {/* El foco empieza en «Cancelar»: es la opción segura. */}
        <div className="flex justify-end">
          <button type="button" data-foco-inicial className="btn-secundario" disabled={eliminando} onClick={alCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </ModalAccesible>
  );
}
