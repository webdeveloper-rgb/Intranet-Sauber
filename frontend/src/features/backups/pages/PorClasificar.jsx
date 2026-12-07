import { useCallback, useEffect, useState } from "react";
import PageHeading from "../../../shared/ui/PageHeading";
import { api } from "../../../shared/api/client";
import ClasificacionPendiente from "../components/ClasificacionPendiente";

export default function PorClasificar({
  copias,
  cargando,
  error,
  onClasificar,
  onRecargar,
  onNavigate,
}) {
  const pendientes = (copias || []).filter((c) => c.estado === "REVISION");
  const [reglas, setReglas] = useState([]);
  const [reglasCargando, setReglasCargando] = useState(true);
  const [errorReglas, setErrorReglas] = useState("");
  const [reglaEliminando, setReglaEliminando] = useState(null);
  const [mensajeReglas, setMensajeReglas] = useState("");

  const cargarReglas = useCallback(async () => {
    setReglasCargando(true);
    setErrorReglas("");
    try {
      const respuesta = await api("clasificacion_reglas");
      setReglas(Array.isArray(respuesta.reglas) ? respuesta.reglas : []);
    } catch (e) {
      setErrorReglas(e.message || "No se pudieron cargar las reglas globales.");
    } finally {
      setReglasCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarReglas();
  }, [cargarReglas]);

  const eliminarRegla = async (regla) => {
    const confirmado = window.confirm(
      `¿Eliminar la regla global para «${regla.software}»? Dejará de aplicarse automáticamente a futuras copias. Las copias que ya se clasificaron no cambiarán.`,
    );
    if (!confirmado) return;

    setReglaEliminando(regla.id);
    setErrorReglas("");
    setMensajeReglas("");
    try {
      const respuesta = await api("clasificacion_regla_eliminar", {
        id: regla.id,
      });
      if (!respuesta.eliminada)
        throw new Error("No se pudo eliminar la regla global.");
      setMensajeReglas(
        "Regla global eliminada. Las copias ya clasificadas no se han modificado.",
      );
      await cargarReglas();
    } catch (e) {
      setErrorReglas(e.message || "No se pudo eliminar la regla global.");
    } finally {
      setReglaEliminando(null);
    }
  };

  const textoEstado = (estado) =>
    ({
      OK: "OK",
      ERROR: "Error confirmado",
      WARNING: "Advertencia",
      RUNNING: "En curso",
    })[estado] ||
    estado ||
    "Sin estado";

  return (
    <section
      className="por-clasificar-page"
      aria-labelledby="por-clasificar-titulo"
      aria-busy={cargando}
    >
      <PageHeading
        id="por-clasificar-titulo"
        eyebrow="Copias"
        title="Errores pendientes de clasificación"
        description="Revisa errores agrupados por su origen y guarda una clasificación reutilizable en toda la plataforma."
        actions={
          <button
            className="btn sec"
            type="button"
            disabled={cargando}
            onClick={() => onRecargar()}
          >
            {cargando ? "Actualizando..." : "Actualizar"}
          </button>
        }
      />
      {error && (
        <div className="errbox" role="alert">
          No se pudieron cargar las copias: {error}{" "}
          <button className="btn sec" onClick={() => onRecargar()}>
            Reintentar
          </button>
        </div>
      )}
      {!error && !pendientes.length && (
        <div className="empty-state" role="status">
          <strong>No hay errores pendientes de clasificación</strong>
          <span>
            Cuando llegue un resultado ambiguo aparecerá aquí agrupado por tipo
            de fallo.
          </span>
        </div>
      )}
      <ClasificacionPendiente
        copias={copias}
        onClasificar={onClasificar}
        onNavigate={onNavigate}
        onRuleCreated={cargarReglas}
        modo="pagina"
      />
      <section
        className="clasificacion-reglas"
        aria-labelledby="clasificacion-reglas-titulo"
        aria-busy={reglasCargando}
      >
        <header className="clasificacion-reglas-cabecera">
          <div>
            <span className="eyebrow">Automatización global</span>
            <h2 id="clasificacion-reglas-titulo">Reglas guardadas</h2>
            <p>Activas para futuras copias en todos los equipos y tareas.</p>
          </div>
          <button
            className="btn sec"
            type="button"
            disabled={reglasCargando}
            onClick={cargarReglas}
          >
            {reglasCargando ? "Actualizando..." : "Actualizar reglas"}
          </button>
        </header>
        {errorReglas && (
          <div className="errbox clasificacion-reglas-error" role="alert">
            No se pudieron actualizar las reglas: {errorReglas}{" "}
            <button className="btn sec" type="button" onClick={cargarReglas}>
              Reintentar
            </button>
          </div>
        )}
        {mensajeReglas && !errorReglas && (
          <p className="clasificacion-reglas-mensaje" role="status">
            {mensajeReglas}
          </p>
        )}
        {reglasCargando && !reglas.length ? (
          <p className="clasificacion-reglas-estado" role="status">
            Cargando reglas globales…
          </p>
        ) : reglas.length ? (
          <ul className="clasificacion-reglas-lista">
            {reglas.map((regla) => (
              <li className="clasificacion-regla" key={regla.id}>
                <div className="clasificacion-regla-firma">
                  <span className="clasificacion-regla-activa">
                    Regla activa
                  </span>
                  <strong>{regla.software || "Software no indicado"}</strong>
                  <span>
                    Código recibido: {regla.codigo_entrada || "sin código"}
                  </span>
                  <p>
                    {regla.descripcion_entrada || "Sin descripción de error"}
                  </p>
                </div>
                <div className="clasificacion-regla-resultado">
                  <span>Clasifica como</span>
                  <strong>
                    {textoEstado(regla.estado)}
                    {regla.estado === "ERROR" && regla.severidad
                      ? ` · ${regla.severidad}`
                      : ""}
                  </strong>
                  {regla.codigo_resultado && (
                    <span>Código: {regla.codigo_resultado}</span>
                  )}
                  {regla.descripcion_resultado && (
                    <p>{regla.descripcion_resultado}</p>
                  )}
                </div>
                <button
                  className="btn sec clasificacion-regla-eliminar"
                  type="button"
                  disabled={reglasCargando || reglaEliminando !== null}
                  onClick={() => eliminarRegla(regla)}
                >
                  {reglaEliminando === regla.id
                    ? "Eliminando…"
                    : "Eliminar regla"}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !errorReglas && (
            <p className="clasificacion-reglas-estado">
              Todavía no hay reglas guardadas.
            </p>
          )
        )}
      </section>
    </section>
  );
}
