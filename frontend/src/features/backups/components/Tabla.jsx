/**
 * Tabla/lista de copias, incluida navegacion accesible al detalle.
 */
import { memo } from "react";
import Tag from "./Tag";
import {
  ef,
  atrasado,
  etiquetaTipo,
  severidad,
} from "../../../shared/lib/logic";
import { rutaHref } from "../../../app/routes";

const Fila = memo(function Fila({ c, onOpen, r, h, resuelto }) {
  const k = ef(c);
  const notas = (c.notas || []).length;
  const sinCopia = c.codigo === "SIN_COPIA";
  const claseEstado =
    {
      ERR: `err sev-${severidad(c)}`,
      WA: "warn",
      RUN: "run",
      REV: "pen",
      INC: "por-clasificar",
    }[k] || "";
  const abrir = () => !sinCopia && onOpen(c.id);
  return (
    <tr
      className={`${claseEstado}${sinCopia ? " sin-copia" : ""}${resuelto ? " resuelto" : ""}`}
      tabIndex={sinCopia ? undefined : 0}
      aria-label={
        sinCopia
          ? undefined
          : `Abrir detalle de la copia de ${c.equipo}, ${c.fecha}`
      }
      onClick={abrir}
      onKeyDown={(e) => {
        if (!sinCopia && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          abrir();
        }
      }}
    >
      <td>
        {sinCopia ? (
          c.fecha
        ) : (
          <a
            className="copia-fila-enlace"
            href={rutaHref(`/copias/${c.id}`)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              abrir();
            }}
          >
            {c.fecha}
          </a>
        )}
      </td>
      <td>{c.cliente}</td>
      <td>
        {c.equipo}
        {c.maquina_virtual ? ` · ${c.maquina_virtual}` : ""}
      </td>
      <td>{etiquetaTipo(c)}</td>
      <td className="estado-celda">
        <Tag c={c} />
        {notas > 0 && (
          <span className="nb" title="Tiene notas de seguimiento">
            Notas: {notas}
          </span>
        )}
        {c.acumuladas > 1 && (
          <span
            className="nb wa"
            title={`Agrupa errores repetidos desde ${c.fecha_primera} hasta ${c.fecha_ultima}`}
          >
            Acumuladas: {c.acumuladas}
          </span>
        )}
        {c.codigo === "SIN_COPIA" && (
          <span
            className="nb al"
            title="Tiempo real transcurrido desde la última copia"
          >
            {c.horas_sin_copia >= 72
              ? `Sin copia · ${c.horas_sin_copia} h (72 h+)`
              : c.horas_sin_copia >= 48
                ? `Sin copia · ${c.horas_sin_copia} h (48 h+)`
                : c.horas_sin_copia >= 24
                  ? `Sin copia · ${c.horas_sin_copia} h (24 h+)`
                  : "Error crítico sin copia"}
          </span>
        )}
        {atrasado(c, h) && (
          <span className="nb al" title="Error sin revisar a tiempo">
            Atrasado: {h} h
          </span>
        )}
        {!sinCopia && r > 1 && c.estado === "ERROR" && (
          <span className="nb wa" title="Errores repetidos en este equipo">
            Repetidos: {r}
          </span>
        )}
      </td>
      <td className="c-desc" title={c.desc_error || ""}>
        {c.codigo && c.codigo !== "SIN_COPIA" ? `[${c.codigo}] ` : ""}
        {c.desc_error || "—"}
      </td>
    </tr>
  );
});

export default function Tabla({
  rows,
  cargando,
  error = "",
  onOpen,
  rep,
  horas,
  claveEquipo,
  sinCopia = false,
}) {
  const resueltos = new Set();
  const porEquipo = new Map();
  (rows || []).forEach((r) => {
    if (!porEquipo.has(r.equipo)) porEquipo.set(r.equipo, []);
    porEquipo.get(r.equipo).push(r);
  });
  porEquipo.forEach((list) => {
    const ordenados = [...list].sort((a, b) =>
      String(a.fecha).localeCompare(String(b.fecha)),
    );
    ordenados.forEach((c, i) => {
      if (
        c.estado === "ERROR" &&
        ordenados.slice(i + 1).some((x) => x.estado === "OK")
      ) {
        resueltos.add(c.id);
      }
    });
  });
  return (
    <div className="wrap">
      {sinCopia ? (
        <table className="sin-copia-table">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Equipo</th>
              <th>Tipo</th>
              <th>Última copia</th>
              <th>Límite 24 h</th>
              <th>Aviso desde</th>
              <th>Detalle</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr className="err" key={c.id}>
                <td>{c.cliente}</td>
                <td>{c.equipo}</td>
                <td>{etiquetaTipo(c)}</td>
                <td>{c.ultima_copia || "Nunca"}</td>
                <td>{c.fecha_esperada || "—"}</td>
                <td>{c.fecha}</td>
                <td>
                  {c.desc_error ||
                    "ERROR CRÍTICO: no ha llegado ninguna copia en las últimas 24 horas."}
                </td>
                <td>
                  <Tag c={c} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan="8" className="vacio">
                  {cargando
                    ? "Cargando..."
                    : error
                      ? "No se pudo comprobar si hay equipos sin copia."
                      : "No hay errores críticos por ausencia de copia."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Equipo</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th className="c-desc">Detalle del resultado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <Fila
                key={c.id}
                c={c}
                onOpen={onOpen}
                r={rep[claveEquipo(c)] || 0}
                h={horas}
                resuelto={resueltos.has(c.id)}
              />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan="6" className="vacio">
                  {cargando
                    ? "Cargando…"
                    : error
                      ? "No se pudo comprobar si hay resultados."
                      : "No hay resultados para estos filtros."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
