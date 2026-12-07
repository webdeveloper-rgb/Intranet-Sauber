/** Configura los filtros de copias usando la barra compartida del panel. */
import { useEffect, useState } from "react";
import { FILTROS, EXTRA, ALERTA, PROGRAMAS } from "../../../shared/lib/logic";
import BarraFiltros from "../../../shared/ui/BarraFiltros";

export default function Filtros({
  filtro,
  setFiltro,
  n,
  f,
  setF,
  resultados,
  total,
  totalCopias,
  softwares = [],
  onNavigate,
  metricasDisponibles = true,
}) {
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const { cli, tipo, software, desde, hasta, orden, horas } = f;
  const filtroEstado =
    FILTROS.find(([clave]) => clave === filtro)?.[1] || filtro;
  const filtrosActivos = [
    ...(filtro !== "todos"
      ? [{ clave: "estado", etiqueta: `Estado: ${filtroEstado}` }]
      : []),
    ...(cli ? [{ clave: "cli", etiqueta: `Búsqueda: ${cli}` }] : []),
    ...(tipo
      ? [
          {
            clave: "tipo",
            etiqueta: `Tipo: ${tipo.startsWith("programa:") ? tipo.slice(9) : tipo}`,
          },
        ]
      : []),
    ...(software
      ? [{ clave: "software", etiqueta: `Software: ${software}` }]
      : []),
    ...(desde ? [{ clave: "desde", etiqueta: `Desde: ${desde}` }] : []),
    ...(hasta ? [{ clave: "hasta", etiqueta: `Hasta: ${hasta}` }] : []),
  ];
  const quitarFiltro = (clave) => {
    if (clave === "estado") setFiltro("todos");
    else setF({ [clave]: "" });
  };
  const limpiarFiltros = () => {
    setFiltro("todos");
    setF({ cli: "", tipo: "", software: "", desde: "", hasta: "" });
  };
  const metricas = [
    {
      key: "fallos",
      label: "Fallos confirmados",
      value: n.p,
      filtro: "pend",
      tono: "error",
    },
    {
      key: "criticos",
      label: "Críticos",
      value: n.crit,
      filtro: "crit",
      tono: "error",
    },
    {
      key: "graves",
      label: "Graves",
      value: n.grave,
      filtro: "grave",
      tono: "warning",
    },
    {
      key: "advertencias",
      label: "Advertencias",
      value: n.wa,
      filtro: "warning",
      tono: "warning",
    },
    {
      key: "pendientes",
      label: "Pendientes de clasificación",
      value: n.inc,
      filtro: "inc",
      tono: "pending",
    },
    {
      key: "correctas",
      label: "Correctas",
      value: n.o,
      filtro: "ok",
      tono: "ok",
    },
    {
      key: "total",
      label: "Total",
      value: totalCopias ?? Math.max(0, total - (n.sc || 0)),
      filtro: "todos",
      tono: "total",
    },
  ];
  const abrirMetrica = (key) => onNavigate?.(`/copias?filtro=${key}`);
  const filtroAlerta = ALERTA[filtro] && n[EXTRA[filtro]] > 0;
  const alertas = (n.sc || 0) + (n.a || 0);
  const filtrosAvanzadosActivos = [tipo, software, desde, hasta].filter(
    Boolean,
  ).length;
  useEffect(() => {
    if (filtrosAvanzadosActivos > 0) setFiltrosAbiertos(true);
  }, [filtrosAvanzadosActivos]);

  return (
    <>
      <nav
        className="copias-metricas"
        aria-label="Estados de copias en el periodo seleccionado"
      >
        {metricas.map((metrica) => (
          <button
            key={metrica.key}
            type="button"
            className={`copias-metrica ${metrica.tono}${filtro === metrica.filtro ? " seleccionada" : ""}`}
            aria-pressed={filtro === metrica.filtro}
            disabled={!onNavigate || !metricasDisponibles}
            onClick={() => abrirMetrica(metrica.filtro)}
          >
            <span>{metrica.label}</span>
            <strong>
              {metricasDisponibles
                ? Number(metrica.value || 0).toLocaleString("es-ES")
                : "—"}
            </strong>
          </button>
        ))}
      </nav>
      <BarraFiltros
        className="fil"
        title="Filtrar copias"
        search={{
          id: "filtro-buscar-copias",
          label: "Buscar",
          value: cli,
          placeholder: "Cliente, equipo, software o error…",
          onChange: (event) => setF({ cli: event.target.value }),
        }}
        fields={[
          {
            id: "filtro-copias",
            className: "fil-estado",
            label: "Estado",
            type: "select",
            value: filtro,
            controlClassName: filtroAlerta ? "al" : "",
            onChange: (event) => setFiltro(event.target.value),
            options: FILTROS.map(([key, label]) => [
              key,
              `${label}${EXTRA[key] ? ` (${n[EXTRA[key]]})` : ""}`,
            ]),
            ariaLabel: "Filtrar copias por estado",
          },
        ]}
        summary={
          <span
            className={`aviso-cuenta${alertas ? " activa" : ""}`}
            title={`Avisos: ${n.sc || 0} errores críticos sin copia y ${n.a || 0} errores atrasados`}
          >
            Avisos <strong>{alertas}</strong>
          </span>
        }
        count={`${resultados}${Number.isFinite(total) ? ` de ${total}` : ""} resultado${resultados === 1 ? "" : "s"}`}
        activeFilters={filtrosActivos}
        onRemoveFilter={quitarFiltro}
        onClear={limpiarFiltros}
      >
        <details
          className="copias-filter-advanced"
          open={filtrosAbiertos}
          onToggle={(event) => setFiltrosAbiertos(event.currentTarget.open)}
        >
          <summary>
            Más filtros
            {filtrosAvanzadosActivos > 0 && (
              <span>{filtrosAvanzadosActivos} activos</span>
            )}
          </summary>
          <BarraFiltros
            title={null}
            className="copias-filter-advanced-fields"
            fields={[
              {
                id: "filtro-tipo-equipo",
                label: "Tipo de equipo",
                type: "select",
                value: tipo,
                onChange: (event) => setF({ tipo: event.target.value }),
                options: [
                  ["", "Todos"],
                  ["usuario", "Usuarios"],
                  ["servidor", "Servidores"],
                  ["programa", "Programas (todos)"],
                  ...PROGRAMAS.map((programa) => [
                    `programa:${programa}`,
                    programa,
                  ]),
                ],
              },
              {
                id: "filtro-software-copia",
                label: "Software de copia",
                type: "select",
                value: software,
                onChange: (event) => setF({ software: event.target.value }),
                options: [
                  ["", "Todos"],
                  ...softwares.map((nombre) => [nombre, nombre]),
                ],
              },
              {
                id: "filtro-fecha-desde",
                label: "Fecha desde",
                type: "date",
                value: desde,
                max: hasta || undefined,
                onChange: (event) => setF({ desde: event.target.value }),
              },
              {
                id: "filtro-fecha-hasta",
                label: "Fecha hasta",
                type: "date",
                value: hasta,
                min: desde || undefined,
                onChange: (event) => setF({ hasta: event.target.value }),
              },
              {
                id: "filtro-orden-copias",
                label: "Ordenar",
                type: "select",
                value: orden,
                onChange: (event) => setF({ orden: event.target.value }),
                options: [
                  ["fecha-desc", "Fecha: recientes primero"],
                  ["fecha-asc", "Fecha: antiguas primero"],
                  ["cliente-az", "Cliente: A a Z"],
                  ["cliente-za", "Cliente: Z a A"],
                  ["equipo-az", "Equipo: A a Z"],
                  ["equipo-za", "Equipo: Z a A"],
                ],
              },
              {
                id: "filtro-avisar-horas",
                label: "Avisar errores tras",
                type: "select",
                value: String(horas),
                onChange: (event) =>
                  setF({ horas: Number(event.target.value) }),
                options: [12, 24, 48, 72].map((horas) => [
                  String(horas),
                  `${horas} h`,
                ]),
              },
            ]}
          />
        </details>
      </BarraFiltros>
    </>
  );
}
