import { useEffect, useState } from "react";
import Icon from "../../../shared/ui/Icon";

const TABS = [
  ["resumen", "Resumen", "inicio"],
  ["copias", "Copias", "copias"],
  ["diagnostico", "Diagnóstico", "eventos"],
  ["configuracion", "Configuración", "settings"],
];

/** Organiza las funciones existentes sin perder los borradores al cambiar de pestaña. */
export default function FichaEquipo({
  equipo,
  pestana = "resumen",
  onCambiar,
  ultimaCopia,
  ultimoInforme,
  copias,
  monitor,
  configuracion,
  datosMonitor,
  cargandoMonitor,
  errorMonitor,
}) {
  const pestanaCanonica = ["monitor", "eventos"].includes(pestana)
    ? "diagnostico"
    : pestana;
  const actual = TABS.some(([key]) => key === pestanaCanonica)
    ? pestanaCanonica
    : "resumen";
  const [visitadas, setVisitadas] = useState([actual]);
  useEffect(() => {
    setVisitadas((prev) => (prev.includes(actual) ? prev : [...prev, actual]));
  }, [actual]);
  const alertas = Array.isArray(datosMonitor?.alertas)
    ? datosMonitor.alertas
    : Array.isArray(equipo.alertas)
      ? equipo.alertas
      : null;
  const errores = Number(equipo.errores_pendientes || 0);
  const eventosWindows = datosMonitor?.eventos_windows;
  const eventosWindowsDisponibles =
    eventosWindows !== null &&
    eventosWindows !== undefined &&
    Number.isFinite(Number(eventosWindows));
  const eventosWindowsCount = eventosWindowsDisponibles
    ? Number(eventosWindows)
    : null;
  const diagnosticoIncompleto = alertas === null || !eventosWindowsDisponibles;
  const alertaCritica = alertas?.some(
    (alerta) => alerta.severidad === "critical",
  );
  const estadoCopias = equipo.tiene_copias
    ? "Copias recibidas correctamente"
    : "Sin historial de copias";
  const estadoMonitor = !equipo.tiene_monitor
    ? "Sin agente de monitorización"
    : cargandoMonitor
      ? "Consultando el último informe…"
      : errorMonitor
        ? "Estado no disponible"
        : !datosMonitor?.monitor
          ? "Informe no disponible"
          : alertaCritica
            ? `${alertas.length} ${alertas.length === 1 ? "alerta crítica activa" : "alertas activas, incluida una crítica"}`
            : alertas?.length
              ? `${alertas.length} ${alertas.length === 1 ? "alerta activa" : "alertas activas"}`
              : eventosWindowsCount > 0
                ? `${eventosWindowsCount} ${eventosWindowsCount === 1 ? "error de Windows" : "errores de Windows"}`
                : diagnosticoIncompleto
                  ? "Diagnóstico parcial; conteos no disponibles"
                  : "Sin alertas de hardware activas";
  const estadoDiagnostico = !equipo.tiene_monitor
    ? "desconocido"
    : cargandoMonitor
      ? "pendiente"
      : errorMonitor || !datosMonitor?.monitor
        ? "desconocido"
        : alertaCritica || eventosWindowsCount > 0
          ? "error"
          : alertas?.length
            ? "aviso"
            : diagnosticoIncompleto
              ? "desconocido"
              : "correcto";
  const detalleDiagnostico = [
    alertas === null
      ? "Alertas de hardware: no disponibles"
      : `${alertas.length} ${alertas.length === 1 ? "alerta de hardware" : "alertas de hardware"}`,
    !eventosWindowsDisponibles
      ? "Eventos de Windows: no disponibles"
      : `${eventosWindowsCount.toLocaleString("es-ES")} ${eventosWindowsCount === 1 ? "error de Windows" : "errores de Windows"}`,
  ].join(" · ");
  const teclado = (event, index) => {
    let siguiente;
    if (event.key === "ArrowRight") siguiente = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft")
      siguiente = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") siguiente = 0;
    else if (event.key === "End") siguiente = TABS.length - 1;
    if (siguiente === undefined) return;
    event.preventDefault();
    onCambiar(TABS[siguiente][0]);
    event.currentTarget.parentElement
      .querySelectorAll('[role="tab"]')
      [siguiente]?.focus();
  };
  const sinAgente = (
    <div className="empty-state">
      <strong>Sin agente de monitorización</strong>
      <span>
        El equipo no tiene un agente asociado para recibir diagnósticos y
        eventos de Windows.
      </span>
    </div>
  );
  const contenido = {
    resumen: (
      <section
        className="ficha-estado-operativo"
        aria-labelledby="ficha-estado-operativo-titulo"
      >
        <div className="ficha-estado-operativo-heading">
          <h2 id="ficha-estado-operativo-titulo">Estado operativo</h2>
        </div>
        <div className="ficha-estado-operativo-row">
          <div className="ficha-estado-operativo-icon">
            <Icon name="copias" size={16} />
          </div>
          <div className="ficha-estado-operativo-content">
            <div className="ficha-estado-operativo-title">
              <h3>Copias</h3>
              <span
                className={`ficha-estado-operativo-status${equipo.tiene_copias ? " correcto" : " desconocido"}`}
              >
                {estadoCopias}
              </span>
              {errores > 0 && (
                <span className="ficha-estado-operativo-status error">
                  {errores}{" "}
                  {errores === 1 ? "fallo registrado" : "fallos registrados"}
                </span>
              )}
            </div>
            <p>
              Última recepción:{" "}
              <strong>
                {ultimaCopia ||
                  (equipo.tiene_copias
                    ? "No disponible"
                    : "Sin historial de copias")}
              </strong>
            </p>
          </div>
          <button
            className="btn sec"
            type="button"
            onClick={() => onCambiar("copias")}
          >
            Abrir Copias <Icon name="arrow" size={14} />
          </button>
        </div>
        <div className="ficha-estado-operativo-row">
          <div className="ficha-estado-operativo-icon">
            <Icon name="eventos" size={16} />
          </div>
          <div className="ficha-estado-operativo-content">
            <div className="ficha-estado-operativo-title">
              <h3>Diagnóstico</h3>
              <span
                className={`ficha-estado-operativo-status ${estadoDiagnostico}`}
              >
                {estadoMonitor}
              </span>
            </div>
            <p>
              Último informe:{" "}
              <strong>{ultimoInforme || "No disponible"}</strong>
            </p>
            <p className="ficha-estado-operativo-detail">
              {detalleDiagnostico}
            </p>
            {errorMonitor && (
              <span className="ficha-status-error" role="alert">
                {errorMonitor}
              </span>
            )}
          </div>
          <button
            className="btn sec"
            type="button"
            onClick={() => onCambiar("diagnostico")}
          >
            Abrir Diagnóstico <Icon name="arrow" size={14} />
          </button>
        </div>
      </section>
    ),
    copias,
    diagnostico: equipo.tiene_monitor ? monitor : sinAgente,
    configuracion: <div className="ficha-configuracion">{configuracion}</div>,
  };
  return (
    <div className="ficha-equipo">
      <div
        className="ficha-tabs"
        role="tablist"
        aria-label="Secciones de la ficha del equipo"
      >
        {TABS.map(([key, label, icon], index) => (
          <button
            type="button"
            key={key}
            role="tab"
            id={`ficha-tab-${key}`}
            aria-selected={actual === key}
            aria-controls={`ficha-panel-${key}`}
            tabIndex={actual === key ? 0 : -1}
            onKeyDown={(event) => teclado(event, index)}
            onClick={() => onCambiar(key)}
          >
            <Icon name={icon} size={17} />
            {label}
            {key === "copias" && errores > 0 && (
              <span className="ficha-tab-count">{errores}</span>
            )}
          </button>
        ))}
      </div>
      {TABS.map(([key]) => (
        <div
          key={key}
          role="tabpanel"
          id={`ficha-panel-${key}`}
          aria-labelledby={`ficha-tab-${key}`}
          className="ficha-tab-panel"
          hidden={actual !== key}
          tabIndex={0}
        >
          {(key === "eventos"
            ? actual === key
            : actual === key || visitadas.includes(key)) && contenido[key]}
        </div>
      ))}
    </div>
  );
}
