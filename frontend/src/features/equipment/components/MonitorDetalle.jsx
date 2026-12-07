import { useEffect, useMemo, useState } from "react";
import { api } from "../../../shared/api/client";
import {
  bytes,
  tiempoEncendido,
  espacioVolumen,
  graficasFisicas,
  fecha,
  productosSoftware,
  licenciaWindows,
} from "../lib/monitorFormatters";
import { generarPdfEquipo, generarPdfProgramasEquipo } from "../lib/monitorPdf";

function Campo({ label, value, ayuda }) {
  if (value == null || value === "") return null;
  return (
    <div className="monitor-campo">
      <dt>{label}</dt>
      <dd>
        {value}
        {ayuda && <small>{ayuda}</small>}
      </dd>
    </div>
  );
}

const SUBTABS = [
  ["salud", "Salud"],
  ["hardware", "Hardware"],
  ["software", "Software"],
  ["eventos", "Eventos de Windows"],
];

function Tarjeta({
  titulo,
  cuenta,
  acciones,
  children,
  ancha = false,
  una = false,
  mostrar = true,
}) {
  if (!mostrar || !children) return null;
  return (
    <article
      className={`monitor-tarjeta${ancha ? " ancha" : ""}${una ? " una" : ""}`}
    >
      <header>
        <h4>{titulo}</h4>
        <span className="monitor-tarjeta-extra">
          {acciones}
          {cuenta != null && (
            <span className="monitor-tarjeta-cuenta">{cuenta}</span>
          )}
        </span>
      </header>
      <div className="monitor-tarjeta-cuerpo">{children}</div>
    </article>
  );
}

function Indicador({ etiqueta, valor, detalle, tono = "neutro", onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      className={`monitor-kpi ${tono}`}
      {...(onClick ? { type: "button", onClick } : {})}
    >
      <span className="monitor-kpi-etiqueta">{etiqueta}</span>
      <strong>{valor}</strong>
      {detalle && <small>{detalle}</small>}
    </Tag>
  );
}

function Lista({ items, render }) {
  if (!items?.length) return null;
  return (
    <div className="monitor-lista">
      {items.map((item, index) => (
        <dl
          className="monitor-campos"
          key={`${item.name || item.model || item.drive || item.slot || index}-${index}`}
        >
          {render(item, index)}
        </dl>
      ))}
    </div>
  );
}

const comparar = (a, b) =>
  String(a ?? "").localeCompare(String(b ?? ""), "es", {
    numeric: true,
    sensitivity: "base",
  });
const COLUMNAS_PROGRAMAS = [
  ["name", "Programa"],
  ["version", "Versión"],
  ["publisher", "Fabricante"],
];

function ListadoProgramas({ programas, equipo, clienteNombre, monitor }) {
  const [filtro, setFiltro] = useState("");
  const [orden, setOrden] = useState({ campo: "name", dir: 1 });
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState("");
  const lista = Array.isArray(programas) ? programas : null;
  const visibles = useMemo(() => {
    if (!lista) return [];
    const q = filtro.trim().toLowerCase();
    const filtrados = q
      ? lista.filter((p) =>
          [p.name, p.version, p.publisher].some((v) =>
            String(v ?? "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : lista;
    return [...filtrados].sort(
      (a, b) =>
        comparar(a[orden.campo], b[orden.campo]) * orden.dir ||
        comparar(a.name, b.name),
    );
  }, [lista, filtro, orden]);
  const ordenarPor = (campo) =>
    setOrden((prev) => ({ campo, dir: prev.campo === campo ? -prev.dir : 1 }));
  const descargar = async () => {
    setError("");
    setGenerando(true);
    try {
      await generarPdfProgramasEquipo({ equipo, clienteNombre, monitor });
    } catch (e) {
      setError(e.message || "No se pudo generar el PDF.");
    } finally {
      setGenerando(false);
    }
  };
  const boton = lista?.length > 0 && (
    <button
      type="button"
      className="btn sec monitor-tarjeta-boton"
      onClick={descargar}
      disabled={generando}
    >
      {generando ? "Generando…" : "Descargar PDF"}
    </button>
  );
  return (
    <Tarjeta
      ancha
      titulo="Programas instalados"
      cuenta={lista ? lista.length.toLocaleString("es-ES") : null}
      acciones={boton}
    >
      {lista === null ? (
        <p className="monitor-programas-vacio">
          El agente todavía no ha enviado la lista de programas.
        </p>
      ) : lista.length === 0 ? (
        <p className="monitor-programas-vacio">
          No se detectaron programas instalados.
        </p>
      ) : (
        <>
          <div className="monitor-programas-barra">
            <input
              type="search"
              value={filtro}
              onChange={(event) => setFiltro(event.target.value)}
              placeholder="Buscar por nombre, versión o fabricante…"
              aria-label="Buscar programas instalados"
            />
            <span role="status" aria-live="polite">
              {filtro
                ? `${visibles.length.toLocaleString("es-ES")} de ${lista.length.toLocaleString("es-ES")}`
                : `${lista.length.toLocaleString("es-ES")} programas`}
            </span>
          </div>
          {error && (
            <div className="errbox" role="alert">
              {error}
            </div>
          )}
          <div
            className="monitor-programas-tabla"
            tabIndex={0}
            role="region"
            aria-label="Listado de programas instalados"
          >
            <table>
              <thead>
                <tr>
                  {COLUMNAS_PROGRAMAS.map(([campo, etiqueta]) => (
                    <th
                      key={campo}
                      scope="col"
                      aria-sort={
                        orden.campo === campo
                          ? orden.dir === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button type="button" onClick={() => ordenarPor(campo)}>
                        {etiqueta}
                        <span aria-hidden="true">
                          {orden.campo === campo
                            ? orden.dir === 1
                              ? "▲"
                              : "▼"
                            : ""}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibles.length ? (
                  visibles.map((p, i) => (
                    <tr key={`${p.name}-${p.version}-${i}`}>
                      <td>{p.name || "—"}</td>
                      <td>{p.version || "—"}</td>
                      <td>{p.publisher || "—"}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="monitor-programas-vacio">
                      Ningún programa coincide con «{filtro}».
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Tarjeta>
  );
}

function tiempoDesde(value, ahora) {
  const timestamp = Date.parse(value || "");
  if (!Number.isFinite(timestamp)) return null;
  const minutos = Math.max(0, Math.floor((ahora - timestamp) / 60000));
  if (minutos < 1) return "hace menos de un minuto";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `hace ${dias} día${dias === 1 ? "" : "s"}`;
}

export default function MonitorDetalle({
  equipo,
  datos,
  cargando,
  error,
  esAdmin = false,
  clienteNombre = "",
  eventos,
}) {
  const monitor = datos?.monitor;
  const modoConfigurado = datos?.event_extraction_mode || "standard";
  const [modoGuardado, setModoGuardado] = useState(modoConfigurado);
  const [modoEventos, setModoEventos] = useState(modoConfigurado);
  const [guardandoModo, setGuardandoModo] = useState(false);
  const [errorModo, setErrorModo] = useState("");
  const [modoActualizado, setModoActualizado] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [errorPdf, setErrorPdf] = useState("");
  const [dialogoPdf, setDialogoPdf] = useState(false);
  const [incluirProgramas, setIncluirProgramas] = useState(false);
  const [subtab, setSubtab] = useState("salud");
  const [horaActual, setHoraActual] = useState(() => Date.now());
  const [copiasEnCurso, setCopiasEnCurso] = useState(
    datos?.copias_en_curso || [],
  );

  useEffect(() => {
    const timer = setInterval(() => setHoraActual(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setCopiasEnCurso(datos?.copias_en_curso || []);
    if (!monitor) return undefined;
    let activa = true;
    const actualizarActividad = () =>
      api(`monitor_backup_activity&id=${encodeURIComponent(equipo.id)}`)
        .then((result) => {
          if (activa) setCopiasEnCurso(result.actividades || []);
        })
        .catch(() => {});
    const timer = setInterval(actualizarActividad, 20_000);
    return () => {
      activa = false;
      clearInterval(timer);
    };
  }, [equipo.id, !!monitor]);

  useEffect(() => {
    setModoGuardado(modoConfigurado);
    setModoEventos(modoConfigurado);
    setErrorModo("");
    setModoActualizado(false);
    setErrorPdf("");
  }, [equipo.id, modoConfigurado]);

  useEffect(() => {
    setSubtab("salud");
  }, [equipo.id]);

  const guardarModoEventos = async () => {
    setGuardandoModo(true);
    setErrorModo("");
    setModoActualizado(false);
    try {
      await api("monitor_event_mode", {
        id: equipo.id,
        event_extraction_mode: modoEventos,
      });
      setModoGuardado(modoEventos);
      setModoActualizado(true);
    } catch (e) {
      setErrorModo(e.message || "No se pudo guardar el modo de extracción.");
    } finally {
      setGuardandoModo(false);
    }
  };

  const elegirModoEventos = (modo) => {
    if (!esAdmin || guardandoModo) return;
    setModoEventos(modo);
    setModoActualizado(false);
    setErrorModo("");
  };

  const navegarModosEventos = (event, modoActual) => {
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        " ",
        "Enter",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    const modoSiguiente = [" ", "Enter"].includes(event.key)
      ? modoActual
      : modoActual === "standard"
        ? "full"
        : "standard";
    elegirModoEventos(modoSiguiente);
    document.querySelector(`[data-modo-eventos="${modoSiguiente}"]`)?.focus();
  };

  if (!monitor && cargando)
    return (
      <div className="monitor-panel monitor-panel-incompleto">
        <div role="status">Cargando especificaciones de Monitor-Equipos…</div>
        {eventos && (
          <section className="monitor-zona monitor-zona-eventos">
            {eventos}
          </section>
        )}
      </div>
    );
  if (!monitor && error)
    return (
      <div className="monitor-panel monitor-panel-incompleto">
        <div className="errbox" role="alert">
          No se pudieron cargar las especificaciones: {error}
        </div>
        {eventos && (
          <section className="monitor-zona monitor-zona-eventos">
            {eventos}
          </section>
        )}
      </div>
    );
  if (!monitor)
    return eventos ? (
      <section className="monitor-zona monitor-zona-eventos">{eventos}</section>
    ) : null;

  const alerts = Array.isArray(datos.alertas)
    ? datos.alertas
    : Array.isArray(equipo.alertas)
      ? equipo.alertas
      : null;
  const modoAgente = monitor.eventExtractionMode || "standard";
  const ultimoInforme = monitor.timestampUtc || datos.monitor_last_seen;
  const minutosDesdeInforme = Number.isFinite(Date.parse(ultimoInforme || ""))
    ? Math.max(0, Math.floor((horaActual - Date.parse(ultimoInforme)) / 60000))
    : null;
  const estadoAgente =
    minutosDesdeInforme == null
      ? { texto: "Sin fecha de informe", clase: "desconocido" }
      : minutosDesdeInforme <= 45
        ? { texto: "Informe reciente", clase: "reciente" }
        : minutosDesdeInforme <= 1440
          ? { texto: "Informe demorado", clase: "demorado" }
          : { texto: "Sin informes en las últimas 24 h", clase: "atrasado" };
  const erroresColeccion = Array.isArray(monitor.collectionErrors)
    ? monitor.collectionErrors
    : null;
  const descargarPdf = async () => {
    setErrorPdf("");
    setDialogoPdf(false);
    setGenerandoPdf(true);
    try {
      await generarPdfEquipo({
        equipo,
        clienteNombre,
        monitor,
        alertas: alerts || [],
      });
      if (incluirProgramas)
        await generarPdfProgramasEquipo({ equipo, clienteNombre, monitor });
    } catch (e) {
      setErrorPdf(e.message || "No se pudo generar el PDF.");
    } finally {
      setGenerandoPdf(false);
    }
  };
  const programasDisponibles = Array.isArray(
    monitor.software?.installedPrograms,
  );
  const placaDisponible = [
    monitor.board?.manufacturer,
    monitor.board?.product,
    monitor.board?.biosVendor,
    monitor.board?.biosVersion,
    monitor.board?.biosDate,
  ].some(Boolean);
  const nAlertas = alerts?.length ?? null;
  const hayCritica = alerts?.some((alert) => alert.severidad === "critical");
  const eventosCount =
    Number.isFinite(Number(datos.eventos_windows)) &&
    datos.eventos_windows != null
      ? Number(datos.eventos_windows)
      : null;
  const teclaSubtab = (event, index) => {
    const destino =
      event.key === "ArrowRight"
        ? (index + 1) % SUBTABS.length
        : event.key === "ArrowLeft"
          ? (index - 1 + SUBTABS.length) % SUBTABS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? SUBTABS.length - 1
              : null;
    if (destino == null) return;
    event.preventDefault();
    setSubtab(SUBTABS[destino][0]);
    event.currentTarget.parentElement
      .querySelectorAll('[role="tab"]')
      [destino]?.focus();
  };
  return (
    <section className="monitor-panel" aria-labelledby="monitor-heading">
      <div className="monitor-heading">
        <h3 id="monitor-heading">Informe del agente</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn sec"
            onClick={() => setDialogoPdf(true)}
            disabled={generandoPdf}
          >
            {generandoPdf ? "Generando PDF…" : "Descargar PDF"}
          </button>
        </div>
      </div>
      {errorPdf && (
        <div className="errbox" role="alert">
          {errorPdf}
        </div>
      )}
      {dialogoPdf && (
        <div className="ov" onClick={() => setDialogoPdf(false)} />
      )}
      {dialogoPdf && (
        <aside
          className="monitor-pdf-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monitor-pdf-dialog-title"
          aria-describedby="monitor-pdf-dialog-description"
        >
          <header className="monitor-pdf-dialog-header">
            <span className="monitor-pdf-dialog-icon" aria-hidden="true">
              PDF
            </span>
            <div>
              <h2 id="monitor-pdf-dialog-title">Preparar informe PDF</h2>
              <p id="monitor-pdf-dialog-description">
                Si incluyes los programas, se descargarán en un segundo PDF
                separado.
              </p>
            </div>
            <button
              type="button"
              className="monitor-pdf-dialog-close"
              aria-label="Cerrar diálogo"
              onClick={() => setDialogoPdf(false)}
            >
              ×
            </button>
          </header>
          <label
            className={`monitor-pdf-option${programasDisponibles ? "" : " disabled"}`}
          >
            <input
              type="checkbox"
              checked={incluirProgramas}
              disabled={!programasDisponibles}
              onChange={(event) => setIncluirProgramas(event.target.checked)}
            />
            <span>
              <strong>Programas instalados</strong>
              <small>
                Descarga un segundo PDF con el nombre, la versión y el
                fabricante de cada programa.
              </small>
            </span>
          </label>
          {!programasDisponibles && (
            <p className="monitor-pdf-unavailable">
              El agente todavía no ha enviado la lista de programas.
            </p>
          )}
          <footer className="monitor-pdf-dialog-actions">
            <button
              type="button"
              className="btn sec"
              onClick={() => setDialogoPdf(false)}
            >
              Cancelar
            </button>
            <button type="button" className="btn" onClick={descargarPdf}>
              {incluirProgramas ? "Descargar 2 PDF" : "Descargar PDF"}
            </button>
          </footer>
        </aside>
      )}
      <div className="monitor-kpis">
        <Indicador
          etiqueta="Agente"
          valor={estadoAgente.texto}
          detalle={
            ultimoInforme
              ? `${fecha(ultimoInforme)} · ${tiempoDesde(ultimoInforme, horaActual)}`
              : "Sin fecha de informe"
          }
          tono={
            {
              reciente: "ok",
              demorado: "aviso",
              atrasado: "error",
              desconocido: "neutro",
            }[estadoAgente.clase]
          }
        />
        <Indicador
          etiqueta="Alertas"
          valor={
            nAlertas === null
              ? "No disponibles"
              : nAlertas === 0
                ? "Ninguna"
                : nAlertas
          }
          detalle={
            hayCritica ? "Incluye una crítica" : nAlertas ? "Ver detalle" : null
          }
          tono={
            nAlertas === null
              ? "neutro"
              : hayCritica
                ? "error"
                : nAlertas
                  ? "aviso"
                  : "ok"
          }
          onClick={() => setSubtab("salud")}
        />
        <Indicador
          etiqueta="Predicción SMART"
          valor={
            monitor.smartPredictFailure == null
              ? "No disponible"
              : monitor.smartPredictFailure
                ? "Fallo previsto"
                : "Sin fallo previsto"
          }
          tono={
            monitor.smartPredictFailure == null
              ? "neutro"
              : monitor.smartPredictFailure
                ? "error"
                : "ok"
          }
        />
        <Indicador
          etiqueta="Eventos de Windows"
          valor={
            eventosCount === null
              ? "No disponibles"
              : eventosCount.toLocaleString("es-ES")
          }
          detalle={eventosCount ? "Errores registrados" : null}
          tono={
            eventosCount === null ? "neutro" : eventosCount > 0 ? "error" : "ok"
          }
          onClick={() => setSubtab("eventos")}
        />
      </div>

      <div
        className="monitor-subtabs"
        role="tablist"
        aria-label="Secciones del diagnóstico"
      >
        {SUBTABS.map(([key, label], index) => (
          <button
            type="button"
            key={key}
            role="tab"
            id={`monitor-tab-${key}`}
            aria-selected={subtab === key}
            aria-controls={`monitor-panel-${key}`}
            tabIndex={subtab === key ? 0 : -1}
            onKeyDown={(event) => teclaSubtab(event, index)}
            onClick={() => setSubtab(key)}
          >
            {label}
            {key === "salud" && nAlertas > 0 && (
              <span
                className={`monitor-subtab-count${hayCritica ? " error" : ""}`}
              >
                {nAlertas}
              </span>
            )}
            {key === "eventos" && eventosCount > 0 && (
              <span className="monitor-subtab-count error">
                {eventosCount > 99 ? "99+" : eventosCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="monitor-panel-salud"
        aria-labelledby="monitor-tab-salud"
        className="monitor-subpanel"
        hidden={subtab !== "salud"}
      >
        <div className="monitor-tarjetas">
          <article
            className={`monitor-alertas monitor-tarjeta ancha${hayCritica ? " critica" : nAlertas ? " aviso" : ""}`}
            role={hayCritica ? "alert" : "status"}
          >
            <header>
              <h4>Alertas activas</h4>
              {nAlertas !== null && (
                <span className="monitor-tarjeta-cuenta">{nAlertas}</span>
              )}
            </header>
            {alerts === null ? (
              <p>Alertas de hardware no disponibles en este informe.</p>
            ) : alerts.length > 0 ? (
              <ul>
                {alerts.map((alert, index) => (
                  <li key={alert.id || `${alert.titulo}-${index}`}>
                    <strong>
                      {alert.severidad === "critical"
                        ? "Crítica"
                        : "Advertencia"}{" "}
                      · {alert.titulo}
                    </strong>
                    {alert.detalle && <span>{alert.detalle}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Sin alertas de hardware activas.</p>
            )}
          </article>
          <Tarjeta ancha titulo="Agente de monitorización">
            <dl className="monitor-campos">
              <Campo
                label="Versión del agente"
                value={monitor.agentVersion || "No informada"}
              />
              <Campo
                label="Modo de eventos aplicado"
                value={
                  modoAgente === "full" ? "Auditoría Completa" : "Estándar"
                }
              />
            </dl>
            {erroresColeccion === null ? (
              <p className="monitor-agent-errores-vacios">
                Este informe no incluía el detalle de errores de lectura; se
                mostrará al recibir un informe actualizado.
              </p>
            ) : erroresColeccion.length > 0 ? (
              <details className="monitor-agent-errores" open>
                <summary>
                  Problemas al recoger datos ({erroresColeccion.length})
                </summary>
                <ul>
                  {erroresColeccion.map((detalle, indice) => (
                    <li key={`${indice}-${detalle}`}>{detalle}</li>
                  ))}
                </ul>
              </details>
            ) : (
              <span className="monitor-agent-sin-errores">
                Sin errores de lectura reportados
              </span>
            )}
          </Tarjeta>
        </div>
      </div>

      <div
        role="tabpanel"
        id="monitor-panel-hardware"
        aria-labelledby="monitor-tab-hardware"
        className="monitor-subpanel"
        hidden={subtab !== "hardware"}
      >
        <div className="monitor-tarjetas">
          <Tarjeta titulo="Sistema" ancha>
            <dl className="monitor-campos">
              <Campo
                label="Sistema operativo"
                value={[
                  monitor.system?.osName,
                  monitor.system?.osVersion,
                  monitor.system?.osArchitecture,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <Campo
                label="Versión de Windows"
                value={monitor.software?.windowsRelease}
              />
              <Campo
                label="Fabricante y modelo"
                value={[monitor.system?.manufacturer, monitor.system?.model]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <Campo
                label="Número de serie"
                value={monitor.system?.serialNumber}
              />
              <Campo label="Dominio" value={monitor.system?.domain} />
              <Campo
                label="Memoria total"
                value={bytes(monitor.system?.totalRamBytes)}
              />
              <Campo
                label="Último arranque"
                value={fecha(monitor.system?.lastBootUtc)}
              />
              <Campo
                label="Tiempo encendido del PC al informe"
                value={tiempoEncendido(
                  monitor.system?.lastBootUtc,
                  monitor.timestampUtc,
                )}
                ayuda="Tiempo desde el último arranque hasta el informe recibido. No son las horas acumuladas del disco."
              />
            </dl>
          </Tarjeta>
          <div className="monitor-par">
            <Tarjeta titulo="Placa base y BIOS" mostrar={placaDisponible}>
              <dl className="monitor-campos">
                <Campo
                  label="Placa"
                  value={[monitor.board?.manufacturer, monitor.board?.product]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <Campo
                  label="BIOS"
                  value={[
                    monitor.board?.biosVendor,
                    monitor.board?.biosVersion,
                    monitor.board?.biosDate,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </dl>
            </Tarjeta>
            <Tarjeta
              titulo="Gráficas"
              cuenta={graficasFisicas(monitor.gpus)?.length || 0}
              mostrar={graficasFisicas(monitor.gpus)?.length >= 1}
            >
              <Lista
                items={graficasFisicas(monitor.gpus)}
                render={(gpu) => (
                  <>
                    <Campo label="Modelo" value={gpu.name} />
                    <Campo label="Memoria" value={bytes(gpu.adapterRamBytes)} />
                  </>
                )}
              />
            </Tarjeta>
            <Tarjeta
              titulo="Procesadores"
              cuenta={monitor.cpus?.length || 0}
              mostrar={monitor.cpus?.length >= 1}
            >
              <Lista
                items={monitor.cpus}
                render={(cpu) => (
                  <>
                    <Campo label="Modelo" value={cpu.name} />
                    <Campo
                      label="Núcleos / procesadores lógicos"
                      value={[cpu.cores, cpu.logicalProcessors]
                        .filter((v) => v != null)
                        .join(" / ")}
                    />
                    <Campo
                      label="Frecuencia máxima"
                      value={
                        cpu.maxClockMHz != null
                          ? `${cpu.maxClockMHz} MHz`
                          : null
                      }
                    />
                    <Campo
                      label="Uso"
                      value={
                        cpu.loadPercent != null ? `${cpu.loadPercent}%` : null
                      }
                    />
                  </>
                )}
              />
            </Tarjeta>
            <Tarjeta
              titulo="Módulos de memoria"
              cuenta={monitor.ram?.length || 0}
              mostrar={monitor.ram?.length >= 1}
            >
              <Lista
                items={monitor.ram}
                render={(module) => (
                  <>
                    <Campo label="Ranura" value={module.slot} />
                    <Campo
                      label="Capacidad"
                      value={bytes(module.capacityBytes)}
                    />
                    <Campo
                      label="Tipo / velocidad"
                      value={[
                        module.type,
                        module.speedMHz != null
                          ? `${module.speedMHz} MHz`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                    <Campo
                      label="Fabricante / referencia"
                      value={[module.manufacturer, module.partNumber]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  </>
                )}
              />
            </Tarjeta>
            <Tarjeta
              titulo="Baterías"
              cuenta={monitor.batteries?.length || 0}
              mostrar={monitor.batteries?.length > 0}
            >
              <Lista
                items={monitor.batteries}
                render={(battery) => (
                  <>
                    <Campo label="Batería" value={battery.name} />
                    <Campo
                      label="Carga"
                      value={
                        battery.chargePercent != null
                          ? `${battery.chargePercent}%`
                          : null
                      }
                    />
                    <Campo
                      label="Salud"
                      value={
                        battery.healthPercent != null
                          ? `${battery.healthPercent}%`
                          : null
                      }
                    />
                    <Campo
                      label="Capacidad de diseño / actual"
                      value={[
                        bytes(battery.designCapacity),
                        bytes(battery.fullChargeCapacity),
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    />
                  </>
                )}
              />
            </Tarjeta>
          </div>
          <Tarjeta
            ancha
            titulo="Discos"
            cuenta={monitor.disks?.length || 0}
            mostrar={monitor.disks?.length >= 1}
          >
            <Lista
              items={monitor.disks}
              render={(disk) => (
                <>
                  <Campo label="Modelo" value={disk.model} />
                  <Campo
                    label="Vida útil restante"
                    value={
                      disk.lifeLeftPercent != null
                        ? `${disk.lifeLeftPercent}%`
                        : "No disponible"
                    }
                  />
                  {disk.lifeLeftPercent == null && (
                    <Campo label="Estado reportado" value={disk.healthStatus} />
                  )}
                  <Campo
                    label="Capacidad del disco físico / tipo"
                    value={[bytes(disk.sizeBytes), disk.mediaType, disk.busType]
                      .filter(Boolean)
                      .join(" · ")}
                    ayuda="Capacidad del dispositivo físico; puede diferir del espacio utilizable de las particiones."
                  />
                  <Campo
                    label="Temperatura"
                    value={
                      disk.temperatureC != null
                        ? `${disk.temperatureC} °C`
                        : null
                    }
                  />
                  <Campo
                    label="Desgaste reportado"
                    value={
                      disk.wearPercent != null ? `${disk.wearPercent}%` : null
                    }
                  />
                  <Campo
                    label="Uso acumulado del disco"
                    value={
                      disk.powerOnHours != null
                        ? `${Number(disk.powerOnHours).toLocaleString("es-ES")} h`
                        : null
                    }
                    ayuda="Contador de horas de funcionamiento del disco durante toda su vida; no se reinicia al apagar el PC."
                  />
                  <Campo
                    label="Errores lectura / escritura"
                    value={[disk.readErrorsTotal, disk.writeErrorsTotal]
                      .filter((v) => v != null)
                      .join(" / ")}
                  />
                </>
              )}
            />
          </Tarjeta>
          <Tarjeta
            ancha
            titulo="Volúmenes"
            cuenta={monitor.volumes?.length || 0}
            mostrar={monitor.volumes?.length >= 1}
          >
            <Lista
              items={monitor.volumes}
              render={(volume) => (
                <>
                  <Campo
                    label="Unidad"
                    value={[volume.drive, volume.label]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                  <Campo
                    label="Espacio libre / capacidad del volumen"
                    value={espacioVolumen(volume)}
                    ayuda="Espacio de esta unidad lógica. Se muestra aparte de la capacidad física del disco."
                  />
                  <Campo
                    label="Sistema de archivos"
                    value={volume.fileSystem}
                  />
                </>
              )}
            />
          </Tarjeta>
        </div>
      </div>

      <div
        role="tabpanel"
        id="monitor-panel-software"
        aria-labelledby="monitor-tab-software"
        className="monitor-subpanel"
        hidden={subtab !== "software"}
      >
        <div className="monitor-tarjetas">
          <Tarjeta titulo="Software y protección" ancha una>
            <dl className="monitor-campos">
              <Campo
                label="Antivirus detectado"
                value={productosSoftware(monitor.software, "antivirusProducts")}
                ayuda="Combina productos registrados en el Centro de seguridad y nombres de aplicaciones conocidas."
              />
              <Campo
                label="Software de copias detectado"
                value={productosSoftware(monitor.software, "backupProducts")}
              />
              <Campo
                label="Licencia de Windows"
                value={licenciaWindows(monitor.software)}
              />
            </dl>
          </Tarjeta>
          <ListadoProgramas
            programas={monitor.software?.installedPrograms}
            equipo={equipo}
            clienteNombre={clienteNombre}
            monitor={monitor}
          />
        </div>
      </div>

      <div
        role="tabpanel"
        id="monitor-panel-eventos"
        aria-labelledby="monitor-tab-eventos"
        className="monitor-subpanel monitor-zona-eventos"
        hidden={subtab !== "eventos"}
      >
        <div className="monitor-modo-eventos">
          <details className="monitor-eventos-config">
            <summary>
              <span>Configuración del agente</span>
              <span
                className={
                  modoAgente === modoGuardado ? "correcto" : "pendiente"
                }
              >
                {modoAgente === modoGuardado
                  ? `Modo ${modoGuardado === "full" ? "Auditoría Completa" : "Estándar"} · Sincronizado`
                  : `Modo ${modoGuardado === "full" ? "Auditoría Completa" : "Estándar"} · Pendiente de aplicar`}
              </span>
            </summary>
            <div className="monitor-eventos-config-contenido">
              <p>El modo decide qué eventos nuevos envía el agente.</p>
              <div className="monitor-modo-aplicado" aria-live="polite">
                <span>
                  Configurado:{" "}
                  <strong>
                    {modoGuardado === "full"
                      ? "Auditoría Completa"
                      : "Estándar"}
                  </strong>
                </span>
                <span>
                  Aplicado por el agente:{" "}
                  <strong>
                    {modoAgente === "full" ? "Auditoría Completa" : "Estándar"}
                  </strong>
                </span>
              </div>
              <div
                className="monitor-modo-comparativa"
                role="radiogroup"
                aria-label="Modo de extracción de eventos"
              >
                <article
                  className={`monitor-modo-opcion${modoEventos === "standard" ? " seleccionado" : ""}${modoAgente === "standard" ? " aplicado" : ""}`}
                  role="radio"
                  aria-checked={modoEventos === "standard"}
                  aria-disabled={!esAdmin || guardandoModo}
                  tabIndex={
                    esAdmin && !guardandoModo && modoEventos === "standard"
                      ? 0
                      : -1
                  }
                  data-modo-eventos="standard"
                  onClick={() => elegirModoEventos("standard")}
                  onKeyDown={(event) => navegarModosEventos(event, "standard")}
                >
                  <h4>Estándar</h4>
                  <ul>
                    <li>System y Application.</li>
                    <li>Error y Crítico.</li>
                    <li>Menos volumen.</li>
                  </ul>
                </article>
                <article
                  className={`monitor-modo-opcion${modoEventos === "full" ? " seleccionado" : ""}${modoAgente === "full" ? " aplicado" : ""}`}
                  role="radio"
                  aria-checked={modoEventos === "full"}
                  aria-disabled={!esAdmin || guardandoModo}
                  tabIndex={
                    esAdmin && !guardandoModo && modoEventos === "full" ? 0 : -1
                  }
                  data-modo-eventos="full"
                  onClick={() => elegirModoEventos("full")}
                  onKeyDown={(event) => navegarModosEventos(event, "full")}
                >
                  <h4>Auditoría Completa</h4>
                  <ul>
                    <li>Todos los canales disponibles.</li>
                    <li>
                      Crítico, Error, Advertencia, Información y Detallado.
                    </li>
                    <li>Hasta 500 eventos por informe.</li>
                  </ul>
                </article>
              </div>
              {esAdmin && (
                <button
                  className="btn sec"
                  disabled={guardandoModo || modoEventos === modoGuardado}
                  onClick={guardarModoEventos}
                >
                  {guardandoModo ? "Guardando…" : "Guardar modo"}
                </button>
              )}
              <span
                className={`monitor-modo-estado${errorModo ? " error" : ""}`}
                role={errorModo ? "alert" : "status"}
                aria-live="polite"
              >
                {errorModo ||
                  (modoActualizado
                    ? "Modo guardado. El agente lo aplicará en su próximo envío."
                    : modoAgente !== modoGuardado
                      ? "El agente todavía está aplicando el modo anterior; se actualizará en su próximo envío."
                      : "")}
              </span>
            </div>
          </details>
        </div>
        {eventos}
      </div>
    </section>
  );
}
