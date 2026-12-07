import { useMemo, useState } from "react";

const TIPOS = [
  ["OK", "OK"],
  ["ERROR", "Error confirmado"],
  ["WARNING", "Advertencia"],
  ["RUNNING", "En curso"],
];
const NIVELES_ERROR = [
  ["leve", "Error leve"],
  ["normal", "Error"],
  ["grave", "Error grave"],
  ["critico", "Error crítico"],
];

const claveGrupo = (c) =>
  [c.software ?? "", c.codigo ?? "", c.desc_error ?? ""].join("\u001f");

const grupoPayload = (g) => ({
  software: g.software ?? "",
  codigo: g.codigo ?? "",
  desc_error: g.desc_error ?? "",
});

function GrupoPorClasificar({
  grupo,
  onClasificar,
  onNavigate,
  onRuleCreated,
}) {
  const [estado, setEstado] = useState("ERROR");
  const [severidad, setSeveridad] = useState(
    grupo.severidades.size === 1 ? [...grupo.severidades][0] : "normal",
  );
  const [codigo, setCodigo] = useState(grupo.codigo ?? "");
  const [descripcion, setDescripcion] = useState(grupo.desc_error ?? "");
  const [ocupado, setOcupado] = useState(false);
  const enviar = async () => {
    setOcupado(true);
    const ok = await onClasificar(grupoPayload(grupo), {
      estado,
      severidad: estado === "ERROR" ? severidad : "normal",
      codigo: codigo.trim(),
      desc_error: descripcion.trim(),
    });
    if (ok) await onRuleCreated?.();
    else setOcupado(false);
  };
  return (
    <article className="clasificacion-item">
      <div className="clasificacion-error">
        <div className="clasificacion-meta">
          <span className="clasificacion-status">
            Pendiente de clasificación
          </span>
          {grupo.fecha && (
            <time dateTime={String(grupo.fecha).replace(" ", "T")}>
              Último registro: {grupo.fecha}
            </time>
          )}
          <span>
            {grupo.total} copia{grupo.total === 1 ? "" : "s"}
          </span>
          <span>
            {grupo.equipos.size} equipo{grupo.equipos.size === 1 ? "" : "s"}
          </span>
          <span>
            {grupo.tareas.size} tarea{grupo.tareas.size === 1 ? "" : "s"}
          </span>
          <span>
            {grupo.vms.size} VM{grupo.vms.size === 1 ? "" : "s"}
          </span>
          <span>{grupo.software || "Software no indicado"}</span>
          <span>Código: {grupo.codigo || "sin código"}</span>
        </div>
        <strong>{grupo.desc_error || "Error sin descripción"}</strong>
        {grupo.evidencias.size === 1 ? (
          <small>Evidencia registrada: {[...grupo.evidencias][0]}</small>
        ) : grupo.evidencias.size > 1 ? (
          <small>
            {grupo.evidencias.size} evidencias distintas en el grupo; no hay una
            única evidencia representativa
          </small>
        ) : null}
        {onNavigate && (
          <button
            className="clasificacion-historial"
            type="button"
            onClick={() =>
              onNavigate(
                grupo.copiaId
                  ? `/copias/${grupo.copiaId}`
                  : "/copias?filtro=inc",
              )
            }
          >
            Abrir una copia del grupo en historial ↗
          </button>
        )}
      </div>
      <div className="clasificacion-divider" />
      <div className="clasificacion-controles">
        <label>
          <span>Clasificar como</span>
          <select
            value={estado}
            disabled={ocupado}
            onChange={(event) => setEstado(event.target.value)}
          >
            {TIPOS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Código</span>
          <input
            value={codigo}
            disabled={ocupado || estado === "OK"}
            onChange={(event) => setCodigo(event.target.value)}
            placeholder={estado === "OK" ? "No aplica" : "Ej.: ERROR_DESTINO"}
          />
        </label>
        {estado === "ERROR" && (
          <label>
            <span>Nivel</span>
            <select
              value={severidad}
              disabled={ocupado}
              onChange={(event) => setSeveridad(event.target.value)}
            >
              {NIVELES_ERROR.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="clasificacion-descripcion">
          <span>Descripción</span>
          <textarea
            rows="5"
            value={descripcion}
            disabled={ocupado || estado === "OK"}
            onChange={(event) => setDescripcion(event.target.value)}
            placeholder={
              estado === "OK"
                ? "Se limpiará el error"
                : "Motivo que quedará en el historial"
            }
          />
        </label>
        <button
          className="btn"
          type="button"
          disabled={ocupado || (estado !== "OK" && !descripcion.trim())}
          onClick={enviar}
        >
          {ocupado
            ? "Guardando regla y aplicando..."
            : "Guardar regla y aplicar"}
        </button>
      </div>
    </article>
  );
}

export default function ClasificacionPendiente({
  copias,
  onClasificar,
  onFiltrar,
  onNavigate,
  onRuleCreated,
  modo = "bloque",
}) {
  const grupos = useMemo(() => {
    const mapa = new Map();
    (copias || [])
      .filter((c) => c.estado === "REVISION")
      .forEach((c) => {
        const key = claveGrupo(c);
        const actual = mapa.get(key);
        if (actual) {
          actual.total += 1;
          if (c.equipo) actual.equipos.add(c.equipo);
          if (c.tarea) actual.tareas.add(c.tarea);
          if (c.maquina_virtual) actual.vms.add(c.maquina_virtual);
          if (c.clasificacion_evidencia)
            actual.evidencias.add(c.clasificacion_evidencia);
          if (c.severidad) actual.severidades.add(c.severidad);
          if (String(c.fecha) > String(actual.fecha)) {
            actual.fecha = c.fecha;
            actual.copiaId = c.id;
          }
          return;
        }
        mapa.set(key, {
          ...c,
          copiaId: c.id,
          fecha: c.fecha,
          total: 1,
          equipos: new Set(c.equipo ? [c.equipo] : []),
          tareas: new Set(c.tarea ? [c.tarea] : []),
          vms: new Set(c.maquina_virtual ? [c.maquina_virtual] : []),
          evidencias: new Set(
            c.clasificacion_evidencia ? [c.clasificacion_evidencia] : [],
          ),
          severidades: new Set(c.severidad ? [c.severidad] : []),
        });
      });
    return [...mapa.values()].sort(
      (a, b) =>
        b.total - a.total || String(b.fecha).localeCompare(String(a.fecha)),
    );
  }, [copias]);

  if (!grupos.length) return null;
  return (
    <section
      className={`clasificacion-pendiente${modo === "pagina" ? " en-pagina" : ""}`}
      aria-labelledby={
        modo === "pagina"
          ? "por-clasificar-titulo"
          : "clasificacion-pendiente-titulo"
      }
    >
      {modo !== "pagina" && (
        <div className="clasificacion-heading">
          <div>
            <span className="eyebrow">Pendiente</span>
            <h2 id="clasificacion-pendiente-titulo">
              Errores pendientes de clasificación
            </h2>
          </div>
          {onFiltrar && (
            <button className="btn sec" type="button" onClick={onFiltrar}>
              {grupos.length} grupo{grupos.length === 1 ? "" : "s"}
            </button>
          )}
        </div>
      )}
      {modo === "pagina" && (
        <div className="clasificacion-resumen">
          {grupos.length} grupo{grupos.length === 1 ? "" : "s"} por revisar
        </div>
      )}
      <div className="clasificacion-lista">
        {grupos.map((grupo) => (
          <GrupoPorClasificar
            key={claveGrupo(grupo)}
            grupo={grupo}
            onClasificar={onClasificar}
            onNavigate={onNavigate}
            onRuleCreated={onRuleCreated}
          />
        ))}
      </div>
    </section>
  );
}
