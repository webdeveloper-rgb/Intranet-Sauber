import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../shared/api/client";
import { norm } from "../../../shared/lib/logic";
import { rutaHref } from "../../../app/routes";
import PageHeading from "../../../shared/ui/PageHeading";
import Paginacion from "../../../shared/ui/Paginacion";
import { usePagination } from "../../../shared/hooks/usePagination";
import Icon from "../../../shared/ui/Icon";
import { estadoVersionAgente } from "../../equipment/lib/monitorFormatters";

const ESTADOS = [
  ["OK", "Correctas", "ok"],
  ["ERROR", "Fallidas", "error"],
  ["WARNING", "Advertencias", "warning"],
  ["REVISION", "Pendientes de clasificación", "pending"],
  ["RUNNING", "En curso", "running"],
];
const conError = (e) =>
  Number(e.errores_pendientes) > 0 ||
  Number(e.total_errores_evento) > 0 ||
  e.sin_copia ||
  e.sin_informe;
const prioridad = (e) =>
  e.critico
    ? 3
    : e.tipo === "servidor" && (Number(e.errores_pendientes) > 0 || e.sin_copia)
      ? 2
      : conError(e)
        ? 1
        : 0;
const erroresRegistrados = (e) =>
  Number(e.errores_pendientes || 0) + Number(e.total_errores_evento || 0);
const destino = (e) =>
  `/clientes/${e.cliente_id || "sin-asignar"}/equipos/${e.id}`;
const FILTROS = [
  ["incidencias", "Con incidencias"],
  ["todos", "Toda la actividad"],
  ["copias", "Fallos de copia"],
  ["sin-copia", "Sin copia >24 h"],
  ["sin-informe", "Sin informe >24 h"],
];

export default function Resumen({ refreshSignal, onNavigate }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [revision, setRevision] = useState(0);
  const cargaInicialCompletada = useRef(false);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("incidencias");
  useEffect(() => {
    let activo = true;
    let pendiente = false;
    const cargar = async () => {
      if (pendiente) return;
      pendiente = true;
      try {
        const data = await api("dashboard_resumen");
        if (activo) {
          setDatos(data);
          setError("");
        }
      } catch (e) {
        if (activo) setError(e.message);
      } finally {
        pendiente = false;
        if (activo) {
          cargaInicialCompletada.current = true;
          setCargando(false);
        }
      }
    };
    if (!cargaInicialCompletada.current) setCargando(true);
    cargar();
    const timer = setInterval(() => {
      if (!document.hidden) cargar();
    }, 60_000);
    return () => {
      activo = false;
      clearInterval(timer);
    };
  }, [refreshSignal, revision]);
  const navegar = useCallback(
    (event, path) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      onNavigate(path);
    },
    [onNavigate],
  );
  const abrirFila = (event, equipo) => {
    if (event.target.closest("a,button,input,select,textarea")) return;
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    onNavigate(destino(equipo));
  };
  const equiposDisponibles = Array.isArray(datos?.equipos);
  const resumen = datos?.resumen;
  const filas = useMemo(
    () =>
      (datos?.equipos || [])
        .filter((e) => {
          if (filtro === "incidencias" && !conError(e)) return false;
          if (filtro === "copias" && !Number(e.errores_pendientes))
            return false;
          if (filtro === "sin-copia" && !e.sin_copia) return false;
          if (filtro === "sin-informe" && !e.sin_informe) return false;
          return norm(
            [e.nombre, e.cliente, e.software].filter(Boolean).join(" "),
          ).includes(norm(busqueda.trim()));
        })
        .sort(
          (a, b) =>
            prioridad(b) - prioridad(a) ||
            erroresRegistrados(b) - erroresRegistrados(a) ||
            a.nombre.localeCompare(b.nombre, "es"),
        ),
    [datos, busqueda, filtro],
  );
  const pagina = usePagination(filas, 6, `${filtro}|${busqueda}`);
  const valor = (n) =>
    n === null || n === undefined ? "—" : Number(n).toLocaleString("es-ES");
  const copiasDisponibles = Array.isArray(datos?.copias);
  const copias = Object.fromEntries(
    (copiasDisponibles ? datos.copias : []).map((c) => [
      c.estado,
      Number(c.total),
    ]),
  );
  const totalCopias = Object.values(copias).reduce((a, b) => a + b, 0);
  const ingesta = datos?.integraciones?.ingesta;
  const sync = datos?.integraciones?.clientes;
  const estadoIngesta = !datos
    ? "Esperando datos"
    : !ingesta
      ? "Sin datos de recepción"
      : ingesta.retrasada
        ? "Recepción retrasada"
        : ingesta.ok === null || ingesta.ok === undefined
          ? "Recepción en curso"
          : Number(ingesta.ok) === 0
            ? "Última recepción con errores"
            : "Recepción al día";
  const estadoClientes = !datos
    ? "Esperando datos"
    : !sync
      ? "Sin datos de sincronización"
      : sync.ok === null || sync.ok === undefined
        ? "Sincronización en curso"
        : Number(sync.ok) === 1
          ? "Última sincronización correcta"
          : "Última sincronización con errores";
  const integraciones = [
    {
      nombre: "Recepción de copias",
      estado: estadoIngesta,
      fecha: ingesta?.fecha || "—",
      tono:
        !datos || !ingesta
          ? "pending"
          : ingesta.retrasada
            ? "warning"
            : ingesta.ok === null || ingesta.ok === undefined
              ? "pending"
              : Number(ingesta.ok) === 0
                ? "error"
                : "ok",
    },
    {
      nombre: "Sincronización de clientes",
      estado: estadoClientes,
      fecha: sync?.fecha || "—",
      tono:
        !datos || !sync || sync.ok === null || sync.ok === undefined
          ? "pending"
          : Number(sync.ok) === 1
            ? "ok"
            : "error",
    },
    {
      nombre: "Agentes de monitorización",
      estado:
        resumen?.agentes === undefined
          ? "Estado no disponible"
          : `${valor(resumen.agentes)} agentes · ${valor(resumen.sin_informe)} sin informar >24 h`,
      fecha: "—",
      tono:
        resumen?.sin_informe > 0
          ? "warning"
          : resumen?.agentes === undefined
            ? "pending"
            : "ok",
      enlace: "/equipos",
      etiquetaEnlace: "Ver equipos",
    },
  ];
  return (
    <section
      className="dashboard-page"
      aria-labelledby="resumen-titulo"
      aria-busy={cargando}
    >
      <PageHeading
        id="resumen-titulo"
        eyebrow="Consola operativa Sauber"
        title="Monitor de recepción y mantenimiento"
        description="Estado de copias recibidas, agentes y equipos que requieren atención."
        actions={
          <div className="dashboard-refresh">
            <span>
              {datos?.actualizado
                ? `Actualizado a las ${new Date(datos.actualizado).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`
                : datos
                  ? "Hora de actualización no disponible"
                  : "Esperando datos"}
            </span>
            <button
              className="btn sec"
              disabled={cargando}
              onClick={() => {
                setCargando(true);
                setRevision((n) => n + 1);
              }}
            >
              <Icon name="refresh" size={15} />
              {cargando ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        }
      />
      {error && (
        <div className="errbox" role="alert">
          {error}.{" "}
          {datos
            ? "Se mantienen los últimos datos recibidos."
            : "No se pudo cargar el resumen."}{" "}
          <button className="btn sec" onClick={() => setRevision((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
      <section
        className="dashboard-panel operations-feed"
        aria-labelledby="recepcion-titulo"
      >
        <div className="dashboard-panel-heading">
          <div>
            <span className="eyebrow">Actividad reciente</span>
            <h2 id="recepcion-titulo">Recepción de copias e integraciones</h2>
          </div>
          <a
            href={rutaHref("/copias")}
            onClick={(event) => navegar(event, "/copias")}
          >
            Abrir historial de copias ↗
          </a>
        </div>
        <div
          className="operations-receipt"
          aria-label="Estados de copia en las últimas 24 horas"
        >
          <strong>
            {copiasDisponibles
              ? `${valor(totalCopias)} resultados en las últimas 24 horas`
              : "Resultados de las últimas 24 horas no disponibles"}
          </strong>
          <div className="operations-receipt-states">
            {ESTADOS.map(([key, label, tono]) => (
              <span key={key}>
                <span className={`status-dot ${tono}`} />
                <strong>
                  {copiasDisponibles ? valor(copias[key] || 0) : "—"}
                </strong>{" "}
                {label}
              </span>
            ))}
          </div>
        </div>
        <div className="operations-integrations-wrap">
          <table className="operations-integrations">
            <thead>
              <tr>
                <th scope="col">Flujo</th>
                <th scope="col">Estado actual</th>
                <th scope="col">Último dato recibido</th>
                <th scope="col">Acceso</th>
              </tr>
            </thead>
            <tbody>
              {integraciones.map((item) => (
                <tr key={item.nombre}>
                  <th scope="row">{item.nombre}</th>
                  <td data-label="Estado actual">
                    <span
                      className={`operations-integration-state ${item.tono}`}
                    >
                      <span className="status-dot" />
                      {item.estado}
                    </span>
                  </td>
                  <td data-label="Último dato recibido">{item.fecha}</td>
                  <td
                    data-label="Acceso"
                    className={
                      !item.enlace
                        ? "operations-integration-no-access"
                        : undefined
                    }
                  >
                    {item.enlace && (
                      <a
                        href={rutaHref(item.enlace)}
                        onClick={(event) => navegar(event, item.enlace)}
                      >
                        {item.etiquetaEnlace} ↗
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section
        className="dashboard-panel dashboard-queue"
        aria-labelledby="cola-titulo"
      >
        <div className="dashboard-panel-heading">
          <div>
            <span className="eyebrow">Atención prioritaria</span>
            <h2 id="cola-titulo">Equipos que requieren atención</h2>
            <p>
              Fallos de copia, informes atrasados y alertas activas. Selecciona
              una fila para abrir la ficha.
            </p>
          </div>
          <nav className="operations-shortcuts" aria-label="Inventarios">
            <a
              href={rutaHref("/equipos")}
              onClick={(event) => navegar(event, "/equipos")}
            >
              Equipos <Icon name="arrow" size={12} />
            </a>
            <a
              href={rutaHref("/servidores")}
              onClick={(event) => navegar(event, "/servidores")}
            >
              Servidores <Icon name="arrow" size={12} />
            </a>
          </nav>
        </div>
        <div className="queue-filters">
          <label>
            <span className="sr-only">Buscar equipo o cliente</span>
            <input
              type="search"
              placeholder="Buscar equipo, cliente o software…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          <label>
            <span className="sr-only">Filtrar actividad</span>
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              {FILTROS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {(busqueda || filtro !== "incidencias") && (
            <button
              className="btn sec"
              onClick={() => {
                setBusqueda("");
                setFiltro("incidencias");
              }}
            >
              Limpiar
            </button>
          )}
          <span>
            {equiposDisponibles
              ? `${filas.length} ${filtro === "incidencias" ? "equipos con incidencias" : "equipos"}`
              : datos
                ? "Datos de equipos no disponibles"
                : "Esperando datos"}
          </span>
        </div>
        {!filas.length && (
          <div className="empty-state" role="status">
            {!equiposDisponibles
              ? !datos && cargando
                ? "Cargando equipos…"
                : "Datos de equipos no disponibles."
              : filtro === "incidencias" && !busqueda
                ? "No hay incidencias activas de copias o monitorización."
                : "No hay equipos que coincidan con estos filtros."}
          </div>
        )}
        <div className="dashboard-table-wrap" hidden={!filas.length}>
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Equipo / cliente</th>
                <th>Copias · estado y última recepción</th>
                <th>Agente · último informe</th>
                <th>Hardware y eventos</th>
                <th>
                  <span className="sr-only">Ficha</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.items.map((e) => {
                const erroresCopia = Number(e.errores_pendientes || 0);
                const ultimoEvento = e.errores_evento?.[0]?.titulo;
                const estadoCopia = erroresCopia
                  ? "Copias recibidas correctamente"
                  : e.sin_copia
                    ? "Sin copia >24 h"
                    : e.copias_en_curso
                      ? "Copia en curso"
                      : e.tiene_copias
                        ? "Copias recibidas correctamente"
                        : "Sin historial de copias";
                const claseCopia = erroresCopia
                  ? "ok"
                  : e.sin_copia
                    ? "warning"
                    : e.copias_en_curso
                      ? "running"
                      : e.tiene_copias
                        ? "ok"
                        : "muted";
                const ultimaCopia =
                  e.ultima_copia ||
                  (e.tiene_copias
                    ? "Fecha no disponible"
                    : "Sin recepción registrada");
                const estadoAgente = !e.tiene_monitor
                  ? "Sin agente"
                  : e.sin_informe
                    ? "Sin informe >24 h"
                    : e.monitor_last_seen
                      ? "Agente informando"
                      : "Informe no disponible";
                const estadoVersion = e.tiene_monitor
                  ? estadoVersionAgente(
                      e.agent_version,
                      datos?.resumen?.agente_ultima_version,
                    )
                  : null;
                const ultimoInforme =
                  e.monitor_last_seen ||
                  (e.tiene_monitor ? "Fecha no disponible" : "—");
                const incidenciaActual =
                  ultimoEvento ||
                  (e.critico ? "Alerta crítica de hardware" : "—");
                return (
                  <tr
                    key={e.id}
                    className="dashboard-row-link"
                    tabIndex={0}
                    role="link"
                    aria-label={`Abrir ficha de ${e.nombre}`}
                    onClick={(event) => abrirFila(event, e)}
                    onKeyDown={(event) => {
                      if (
                        event.target.closest("a,button,input,select,textarea")
                      )
                        return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onNavigate(destino(e));
                      }
                    }}
                  >
                    <td data-label="Equipo / cliente">
                      <span className={`queue-priority level-${prioridad(e)}`}>
                        {
                          ["Sin alertas", "Atención", "Alta", "Crítica"][
                            prioridad(e)
                          ]
                        }
                      </span>
                      <a
                        href={rutaHref(destino(e))}
                        onClick={(event) => navegar(event, destino(e))}
                      >
                        {e.nombre}
                      </a>
                      <small>
                        {e.cliente || "Sin asignar"}
                        {e.tipo === "servidor" ? " · Servidor" : ""}
                      </small>
                    </td>
                    <td data-label="Copias">
                      <span className={`operations-state ${claseCopia}`}>
                        {estadoCopia}
                      </span>
                      {erroresCopia > 0 && (
                        <span className="operations-state error">
                          {erroresCopia}{" "}
                          {erroresCopia === 1
                            ? "fallo registrado"
                            : "fallos registrados"}
                        </span>
                      )}
                      {e.sin_copia && erroresCopia > 0 && (
                        <span className="operations-state warning">
                          Sin copia &gt;24 h
                        </span>
                      )}
                      <small>Última recepción: {ultimaCopia}</small>
                    </td>
                    <td data-label="Agente">
                      <span
                        className={`operations-state${e.sin_informe ? " warning" : !e.tiene_monitor || !e.monitor_last_seen ? " muted" : " ok"}`}
                      >
                        {estadoAgente}
                      </span>
                      {estadoVersion && (
                        <span
                          className={`operations-state ${estadoVersion.clase}`}
                        >
                          {estadoVersion.texto}
                        </span>
                      )}
                      <small>Último informe: {ultimoInforme}</small>
                      {estadoVersion?.detalle && (
                        <small> · {estadoVersion.detalle}</small>
                      )}
                    </td>
                    <td data-label="Hardware y eventos" className="queue-event">
                      {incidenciaActual}
                    </td>
                    <td data-label="Ficha">
                      <a
                        className="queue-open"
                        href={rutaHref(destino(e))}
                        onClick={(event) => navegar(event, destino(e))}
                        aria-label={`Abrir ficha de ${e.nombre}`}
                      >
                        Abrir ficha ↗
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Paginacion
          total={filas.length}
          pagina={pagina.page}
          paginas={pagina.pageCount}
          porPagina={pagina.pageSize}
          onCambiar={pagina.setPage}
          etiqueta="equipos"
        />
        <p className="dashboard-queue-note">
          La falta de informes no confirma una desconexión. «Sin historial de
          copias» indica que no hay copias asociadas a este equipo en el panel;
          no significa que no lleguen avisos.
        </p>
      </section>
    </section>
  );
}
