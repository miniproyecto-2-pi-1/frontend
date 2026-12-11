import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { EntradaSala } from "../../tiempoReal";

const TEXTOS = {
  espera: {
    titulo: "Espera a que te acepten",
    texto: "El anfitrión debe aceptarte para entrar. Deja esta página abierta: entrarás sin hacer nada más.",
    accion: "",
  },
  rechazada: {
    titulo: "El anfitrión no aceptó tu entrada",
    texto: "Si crees que fue un error, habla con esa persona y vuelve a pedirlo.",
    accion: "Volver a pedir",
  },
  expulsado: {
    titulo: "El anfitrión te sacó de esta sala",
    texto: "Ya no puedes ver el chat ni la videollamada. Solo puedes volver si el anfitrión te lo permite.",
    accion: "Intentar entrar",
  },
};

// Lo que se ve en lugar de la sala cuando no se está adentro: sala de espera, rechazo o expulsión.
export function EstadoEntrada({ estado, sala, alReintentar }: { estado: Exclude<EntradaSala, "dentro">; sala: string; alReintentar: () => void }) {
  const { titulo, texto, accion } = TEXTOS[estado];
  const encabezado = useRef<HTMLHeadingElement>(null);
  // Lo que tenía el foco pudo desaparecer (la expulsión quita toda la sala): el foco pasa al título, que además se lee.
  useEffect(() => encabezado.current?.focus(), [estado]);

  return (
    <section aria-labelledby="estado-entrada" className="tarjeta mt-[8dvh] w-full max-w-md text-center">
      {estado === "espera" && <span aria-hidden="true" className="mx-auto mb-4 block size-9 animate-spin rounded-full border-[3px] border-principal/25 border-t-principal" />}
      <h2 id="estado-entrada" ref={encabezado} tabIndex={-1} className="text-xl font-bold focus:outline-none!">
        {titulo}
      </h2>
      <p className="mt-1 font-semibold text-enlace [overflow-wrap:anywhere]">{sala}</p>
      <p className="mt-2 text-suave">{texto}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {accion && (
          <button type="button" onClick={alReintentar} className="btn-secundario">
            {accion}
          </button>
        )}
        <Link to="/salas" className={estado === "espera" ? "btn-secundario" : "btn-principal"}>
          {estado === "espera" ? "Cancelar" : "Ir a Mis salas"}
        </Link>
      </div>
    </section>
  );
}
