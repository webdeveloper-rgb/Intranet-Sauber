import Icon from "../../../shared/ui/Icon";
import NombreEquipoEditor from "../../equipment/components/NombreEquipoEditor";
import TipoEquipoEditor from "../../equipment/components/TipoEquipoEditor";
import RustDeskAcceso from "../../equipment/components/RustDeskAcceso";
import HorarioSemana from "../../equipment/components/HorarioSemana";
import CombinarEquipos from "../../equipment/components/CombinarEquipos";
import TimelineEquipo from "../../equipment/components/TimelineEquipo.jsx";
import CombinarDuplicados from "../../equipment/components/CombinarDuplicados";
/**
 * Vistas jerarquicas de clientes, equipos, asignacion y detalle del historial por equipo.
 */
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { api } from "../../../shared/api/client";
import { norm, TIPOS } from "../../../shared/lib/logic";
import Tag from "../../backups/components/Tag";
import Detalle from "../../backups/components/Detalle";
import MonitorDetalle from "../../equipment/components/MonitorDetalle";
import FichaEquipo from "../../equipment/components/FichaEquipo";
import Eventos from "../../events/pages/Eventos";
import HistorialMaquinaVirtual from "../../equipment/components/HistorialMaquinaVirtual";
import Paginacion from "../../../shared/ui/Paginacion";
import SelectorCliente from "../components/SelectorCliente";
import PageHeading from "../../../shared/ui/PageHeading";
import BarraFiltros from "../../../shared/ui/BarraFiltros";
import { usePagination } from "../../../shared/hooks/usePagination";
import {
  agruparEquiposPorCliente,
  sugerirCliente,
  unir,
} from "../lib/clientes";
import {
  ListaEquiposCliente,
  TarjetasClientes,
} from "../components/DirectorioListas";

const fechaLocal = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleString("es-ES");
};
export default function Clientes({
  sesion,
  refreshSignal = 0,
  clienteId = null,
  equipoId = null,
  pestana = "resumen",
  copiaId = null,
  onNavigate,
}) {
  const admin = sesion?.rol === "admin";
  const [cat, setCat] = useState(null);
  const [equipos, setEquipos] = useState([]);
  const [detalleMonitor, setDetalleMonitor] = useState(null);
  const [revisionCombinacion, setRevisionCombinacion] = useState(0);
  const [cargandoMonitor, setCargandoMonitor] = useState(false);
  const [falloMonitor, setFalloMonitor] = useState("");
  const clienteAbierto = clienteId;
  const equipoAbierto = equipoId;
  const [busqueda, setBusqueda] = useState("");
  const [filtroSatbk, setFiltroSatbk] = useState("satbk");
  const [ordenClientes, setOrdenClientes] = useState("az");
  const [filtroAgenteCliente, setFiltroAgenteCliente] = useState("todos");
  const [softwareCliente, setSoftwareCliente] = useState("");
  const [filtrosEquipo, setFiltrosEquipo] = useState({
    orden: "nombre-az",
    agente: "todos",
    copias: "todos",
    tipo: "",
    software: "",
    desde: "",
    hasta: "",
  });
  const [asignaciones, setAsignaciones] = useState({});
  const [cargando, setCargando] = useState(true);
  const [sync, setSync] = useState(false);
  const [ultimaLectura, setUltimaLectura] = useState(null);
  const [fallo, setFallo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(null);
  const [desasignandoMasivo, setDesasignandoMasivo] = useState(false);
  const [historial, setHistorial] = useState([]);
  const [vistaHistorial, setVistaHistorial] = useState("lista");
  const [copiasPendientes, setCopiasPendientes] = useState([]);
  const [cargandoPendientes, setCargandoPendientes] = useState(false);
  const [maquinasVirtuales, setMaquinasVirtuales] = useState([]);
  const [maquinaVirtualSeleccionada, setMaquinaVirtualSeleccionada] =
    useState(null);
  const [historialFallo, setHistorialFallo] = useState("");
  const [copiaSeleccionada, setCopiaSeleccionada] = useState(null);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [hayMasHistorial, setHayMasHistorial] = useState(false);
  const cargaActual = useRef(0);
  const cargaHistorialActual = useRef(0);
  const equiposActuales = useRef([]);
  const sincronizando = useRef(false);
  const equipoMonitorActual = useRef(null);

  // La copia de la URL (?tab=copias&copia=ID) se abre UNA vez por enlace. Antes se reabría cada vez que
  // cambiaba `historial` (cada refresco automático), así que el detalle reaparecía solo tras cerrarlo.
  const copiaRutaAbierta = useRef(null);
  useEffect(() => {
    if (!copiaId) {
      copiaRutaAbierta.current = null;
      return;
    }
    if (
      !equipoAbierto ||
      !historial.length ||
      copiaRutaAbierta.current === copiaId
    )
      return;
    const copia = historial.find((item) => Number(item.id) === Number(copiaId));
    if (copia) {
      copiaRutaAbierta.current = copiaId;
      setCopiaSeleccionada(copia);
    }
  }, [copiaId, equipoAbierto, historial]);

  const cerrarDetalleCopia = () => {
    setCopiaSeleccionada(null);
    // Quita &copia= de la URL para que recargar o volver atrás no vuelva a abrir el detalle.
    if (copiaId && clienteAbierto !== null && equipoAbierto !== null) {
      onNavigate(
        `/clientes/${encodeURIComponent(String(clienteAbierto))}/equipos/${equipoAbierto}?tab=copias`,
        { replace: true },
      );
    }
  };

  const cargar = useCallback(
    async (silencioso = false, duranteSync = false) => {
      if (sincronizando.current && !duranteSync)
        return { error: "", actualizado: false };
      const carga = ++cargaActual.current;
      if (!silencioso && !equiposActuales.current.length) setCargando(true);
      try {
        const [c, e] = await Promise.all([api("catalogo"), api("equipos")]);
        if (carga !== cargaActual.current)
          return { error: "", actualizado: false };
        if (!Array.isArray(e.equipos))
          throw new Error("La respuesta de equipos no es válida.");
        if (equiposActuales.current.length && !e.equipos.length) {
          throw new Error(
            "La actualización devolvió una lista vacía. Se mantienen los datos anteriores.",
          );
        }
        setCat(c);
        equiposActuales.current = e.equipos;
        setEquipos(e.equipos);
        if (e.correo) setUltimaLectura(e.correo);
        setFallo("");
        return { error: "", actualizado: true };
      } catch (e) {
        if (carga !== cargaActual.current)
          return { error: "", actualizado: false };
        setFallo(e.message);
        return { error: e.message, actualizado: false };
      } finally {
        if (carga === cargaActual.current) setCargando(false);
      }
    },
    [],
  );

  const cargarHistorial = useCallback(
    async (equipoId, cursor = null, anexar = false) => {
      const carga = ++cargaHistorialActual.current;
      setHistorialFallo("");
      if (anexar) setCargandoMas(true);
      else setCargandoHistorial(true);
      try {
        const respuesta = await api("equipo_historial", {
          equipo_id: equipoId,
          ...(cursor
            ? { cursor_fecha: cursor.cursor_fecha, cursor_id: cursor.id }
            : {}),
        });
        if (carga !== cargaHistorialActual.current) return;
        setMaquinasVirtuales(respuesta.maquinas_virtuales || []);
        setHistorial((actual) =>
          anexar ? [...actual, ...respuesta.copias] : respuesta.copias,
        );
        setHayMasHistorial(Boolean(respuesta.hay_mas_historial));
      } catch (e) {
        if (carga === cargaHistorialActual.current)
          setHistorialFallo(e.message);
      } finally {
        if (carga === cargaHistorialActual.current) {
          setCargandoHistorial(false);
          setCargandoMas(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    cargar();
    const timer = setInterval(() => cargar(true), 60000);
    return () => clearInterval(timer);
  }, [cargar]);

  const cargarPendientes = useCallback(async () => {
    if (!admin) return;
    setCargandoPendientes(true);
    try {
      const r = await api("copias_staging_equipos");
      setCopiasPendientes(r.equipos || []);
    } catch (e) {
      // Silencioso
    } finally {
      setCargandoPendientes(false);
    }
  }, [admin]);

  useEffect(() => {
    if (admin) cargarPendientes();
  }, [admin, refreshSignal, cargarPendientes]);

  useEffect(() => {
    if (refreshSignal > 0) {
      cargar(true);
      if (equipoAbierto !== null) cargarHistorial(equipoAbierto);
    }
  }, [refreshSignal, equipoAbierto, cargar, cargarHistorial]);

  useEffect(() => {
    if (equipoAbierto === null) {
      cargaHistorialActual.current += 1;
      setHistorial([]);
      setMaquinasVirtuales([]);
      setMaquinaVirtualSeleccionada(null);
      setHistorialFallo("");
      setHayMasHistorial(false);
      return;
    }
    setMaquinasVirtuales([]);
    setHistorial([]);
    cargarHistorial(equipoAbierto);
  }, [equipoAbierto, cargarHistorial]);

  const clientes = cat?.clientes || [];
  const clientesConSatbk = clientes.filter((cliente) => cliente.tiene_satbk);
  const clientesConSat18 = clientes.filter((cliente) => cliente.tiene_sat18);
  const clientesSinSatbk = clientes.filter((cliente) => !cliente.tiene_satbk);
  const softwaresEquipo = [
    ...new Set(equipos.map((equipo) => equipo.software).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  const equiposPorCliente = useMemo(
    () => agruparEquiposPorCliente(equipos),
    [equipos],
  );
  const idsClientesActivos = new Set(
    clientes.map((cliente) => Number(cliente.id)),
  );
  const idsClientesSinSatbk = new Set(
    clientesSinSatbk.map((cliente) => Number(cliente.id)),
  );
  const equiposClienteInactivo = equipos.filter(
    (equipo) =>
      equipo.cliente_id && !idsClientesActivos.has(Number(equipo.cliente_id)),
  );
  const equiposClienteSinSatbk = equipos.filter(
    (equipo) =>
      equipo.cliente_id && idsClientesSinSatbk.has(Number(equipo.cliente_id)),
  );
  const clienteActual =
    clienteAbierto === "sin-asignar"
      ? { nombre: "Equipos sin asignar" }
      : clienteAbierto === "cliente-inactivo"
        ? { nombre: "Cliente no activo" }
        : clientes.find(
            (cliente) => Number(cliente.id) === Number(clienteAbierto),
          );
  const equipoActual = equipos.find(
    (equipo) => Number(equipo.id) === Number(equipoAbierto),
  );
  const clientesAsignables = equipoActual?.tiene_copias
    ? clientes.filter((cliente) => cliente.tiene_satbk)
    : clientes;
  const clienteAsignadoActual = clientes.find(
    (cliente) => Number(cliente.id) === Number(equipoActual?.cliente_id),
  );
  const asignacionSinSatbk = Boolean(
    equipoActual?.tiene_copias &&
    equipoActual?.cliente_id &&
    clienteAsignadoActual &&
    !clienteAsignadoActual.tiene_satbk,
  );
  useEffect(() => {
    let activa = true;
    if (!equipoActual?.tiene_monitor) {
      equipoMonitorActual.current = null;
      setDetalleMonitor(null);
      setFalloMonitor("");
      setCargandoMonitor(false);
      return () => {
        activa = false;
      };
    }
    if (equipoMonitorActual.current !== equipoActual.id) {
      equipoMonitorActual.current = equipoActual.id;
      setDetalleMonitor(null);
    }
    setFalloMonitor("");
    setCargandoMonitor(true);
    api(`monitor_equipo&id=${encodeURIComponent(equipoActual.id)}`)
      .then((result) => {
        if (activa) setDetalleMonitor(result);
      })
      .catch((error) => {
        if (activa) setFalloMonitor(error.message);
      })
      .finally(() => {
        if (activa) setCargandoMonitor(false);
      });
    return () => {
      activa = false;
    };
  }, [
    equipoActual?.id,
    equipoActual?.tiene_monitor,
    refreshSignal,
    revisionCombinacion,
  ]);
  const equiposCliente = useMemo(() => {
    if (clienteAbierto === "sin-asignar")
      return equipos.filter((equipo) => !equipo.cliente_id);
    if (clienteAbierto === "sin-satbk")
      return equipos.filter(
        (equipo) =>
          equipo.cliente_id &&
          idsClientesSinSatbk.has(Number(equipo.cliente_id)),
      );
    if (clienteAbierto === "cliente-inactivo")
      return equipos.filter(
        (equipo) =>
          equipo.cliente_id &&
          !idsClientesActivos.has(Number(equipo.cliente_id)),
      );
    if (clienteAbierto === null) return [];
    return equipos.filter(
      (equipo) => Number(equipo.cliente_id) === Number(clienteAbierto),
    );
  }, [equipos, clienteAbierto, cat]);
  const textoBusqueda = norm(busqueda.trim());
  const clientesPorSatbk = useMemo(() => {
    if (filtroSatbk === "satbk")
      return clientes.filter((cliente) => cliente.tiene_satbk);
    if (filtroSatbk === "sat18")
      return clientes.filter((cliente) => cliente.tiene_sat18);
    if (filtroSatbk === "ambos")
      return clientes.filter(
        (cliente) => cliente.tiene_satbk && cliente.tiene_sat18,
      );
    return clientes.filter(
      (cliente) => cliente.tiene_satbk || cliente.tiene_sat18,
    );
  }, [clientes, filtroSatbk]);
  const clientesPorEquipo = useMemo(
    () =>
      clientesPorSatbk.filter((cliente) => {
        const relacionados = equiposPorCliente.get(Number(cliente.id)) || [];
        if (
          filtroAgenteCliente === "con" &&
          !relacionados.some((equipo) => equipo.tiene_monitor)
        )
          return false;
        if (
          filtroAgenteCliente === "sin" &&
          relacionados.some((equipo) => equipo.tiene_monitor)
        )
          return false;
        if (
          softwareCliente &&
          !relacionados.some((equipo) => equipo.software === softwareCliente)
        )
          return false;
        return true;
      }),
    [clientesPorSatbk, equiposPorCliente, filtroAgenteCliente, softwareCliente],
  );
  const clientesFiltrados = useMemo(
    () =>
      clientesPorEquipo
        .filter((cliente) => {
          const datos = unir(cliente.nombre, cliente.codigo);
          return !textoBusqueda || norm(datos).includes(textoBusqueda);
        })
        .sort(
          (a, b) =>
            String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", {
              sensitivity: "base",
            }) * (ordenClientes === "az" ? 1 : -1),
        ),
    [clientesPorEquipo, textoBusqueda, ordenClientes],
  );
  const equiposFiltrados = useMemo(
    () =>
      equiposCliente
        .filter((equipo) => {
          if (
            textoBusqueda &&
            !norm(
              unir(
                equipo.nombre,
                equipo.software,
                equipo.programa,
                equipo.sugerido,
                equipo.origen,
                equipo.tipo,
              ),
            ).includes(textoBusqueda)
          )
            return false;
          if (filtrosEquipo.agente === "con" && !equipo.tiene_monitor)
            return false;
          if (filtrosEquipo.agente === "sin" && equipo.tiene_monitor)
            return false;
          if (filtrosEquipo.copias === "con" && !equipo.tiene_copias)
            return false;
          if (filtrosEquipo.copias === "sin" && equipo.tiene_copias)
            return false;
          if (
            filtrosEquipo.tipo &&
            filtrosEquipo.tipo !== "todos" &&
            equipo.tipo !== filtrosEquipo.tipo
          )
            return false;
          if (
            filtrosEquipo.software &&
            equipo.software !== filtrosEquipo.software
          )
            return false;
          if (
            filtrosEquipo.desde &&
            (!equipo.fecha_creacion ||
              equipo.fecha_creacion < filtrosEquipo.desde)
          )
            return false;
          if (
            filtrosEquipo.hasta &&
            (!equipo.fecha_creacion ||
              equipo.fecha_creacion > filtrosEquipo.hasta)
          )
            return false;
          return true;
        })
        .sort((a, b) => {
          if (filtrosEquipo.orden === "nombre-za")
            return String(b.nombre || "").localeCompare(
              String(a.nombre || ""),
              "es",
              { sensitivity: "base" },
            );
          if (filtrosEquipo.orden === "alta-reciente")
            return (
              String(b.fecha_creacion || "").localeCompare(
                String(a.fecha_creacion || ""),
              ) || String(a.nombre).localeCompare(String(b.nombre), "es")
            );
          if (filtrosEquipo.orden === "alta-antigua")
            return (
              String(a.fecha_creacion || "").localeCompare(
                String(b.fecha_creacion || ""),
              ) || String(a.nombre).localeCompare(String(b.nombre), "es")
            );
          if (filtrosEquipo.orden === "informe-reciente")
            return (
              String(b.monitor_last_seen || "").localeCompare(
                String(a.monitor_last_seen || ""),
              ) || String(a.nombre).localeCompare(String(b.nombre), "es")
            );
          return String(a.nombre || "").localeCompare(
            String(b.nombre || ""),
            "es",
            { sensitivity: "base" },
          );
        }),
    [equiposCliente, textoBusqueda, filtrosEquipo],
  );
  const filtrosActivosClientes = [
    ...(busqueda.trim()
      ? [{ clave: "busqueda", etiqueta: `Búsqueda: ${busqueda.trim()}` }]
      : []),
    ...(filtroAgenteCliente !== "todos"
      ? [
          {
            clave: "agente",
            etiqueta:
              filtroAgenteCliente === "con" ? "Con agente" : "Sin agente",
          },
        ]
      : []),
    ...(softwareCliente
      ? [{ clave: "software", etiqueta: `Programa: ${softwareCliente}` }]
      : []),
  ];
  const filtrosActivosEquipos = [
    ...(busqueda.trim()
      ? [{ clave: "busqueda", etiqueta: `Búsqueda: ${busqueda.trim()}` }]
      : []),
    ...(filtrosEquipo.agente !== "todos"
      ? [
          {
            clave: "agente",
            etiqueta:
              filtrosEquipo.agente === "con" ? "Con agente" : "Sin agente",
          },
        ]
      : []),
    ...(filtrosEquipo.copias !== "todos"
      ? [
          {
            clave: "copias",
            etiqueta:
              filtrosEquipo.copias === "con" ? "Con copias" : "Sin copias",
          },
        ]
      : []),
    ...(filtrosEquipo.tipo
      ? [{ clave: "tipo", etiqueta: `Tipo: ${filtrosEquipo.tipo}` }]
      : []),
    ...(filtrosEquipo.software
      ? [{ clave: "software", etiqueta: `Programa: ${filtrosEquipo.software}` }]
      : []),
    ...(filtrosEquipo.desde
      ? [{ clave: "desde", etiqueta: `Alta desde: ${filtrosEquipo.desde}` }]
      : []),
    ...(filtrosEquipo.hasta
      ? [{ clave: "hasta", etiqueta: `Alta hasta: ${filtrosEquipo.hasta}` }]
      : []),
  ];
  const paginaClientes = usePagination(
    clientesFiltrados,
    24,
    `${textoBusqueda}|${filtroSatbk}|${ordenClientes}|${filtroAgenteCliente}|${softwareCliente}`,
  );
  const paginaEquipos = usePagination(
    equiposFiltrados,
    24,
    `${clienteAbierto}|${textoBusqueda}|${JSON.stringify(filtrosEquipo)}`,
  );
  const equiposSinAsignar = equipos.filter((equipo) => !equipo.cliente_id);
  const totalServidores = equiposCliente.filter(
    (equipo) => equipo.tipo === "servidor",
  ).length;
  const equipoSugerencia = equipoActual?.sugerido
    ? sugerirCliente(clientesAsignables, equipoActual.sugerido)
    : undefined;
  const otrosMismoNombre = equipoActual
    ? equipos.filter(
        (otro) =>
          Number(otro.id) !== Number(equipoActual.id) &&
          norm(String(otro.nombre || "")) ===
            norm(String(equipoActual.nombre || "")),
      )
    : [];
  const seleccionGuardada = asignaciones[equipoActual?.id];
  const seleccionGuardadaValida = clientesAsignables.some(
    (cliente) => Number(cliente.id) === Number(seleccionGuardada),
  );
  const clienteActualElegible = clientesAsignables.some(
    (cliente) => Number(cliente.id) === Number(equipoActual?.cliente_id),
  );
  const clienteElegido = seleccionGuardadaValida
    ? seleccionGuardada
    : asignacionSinSatbk
      ? ""
      : clienteActualElegible
        ? equipoActual?.cliente_id
        : (equipoSugerencia?.id ?? "");
  const clienteElegidoInfo = clientes.find(
    (cliente) => Number(cliente.id) === Number(clienteElegido),
  );
  const hayCambioAsignacion =
    Number(clienteElegido) > 0 &&
    Number(clienteElegido) !== Number(equipoActual?.cliente_id || 0);
  const u = cat?.ultima;

  const sincronizar = async () => {
    if (sincronizando.current) return;
    sincronizando.current = true;
    cargaActual.current += 1;
    setSync(true);
    setFallo("");
    setMensaje("");
    let falloSync = "";
    try {
      await api("sync", {});
    } catch (e) {
      falloSync = e.message;
    }
    try {
      const resultado = await cargar(true, true);
      if (falloSync)
        setFallo(
          resultado.error
            ? `${falloSync}. No se pudieron actualizar los datos: ${resultado.error}`
            : falloSync,
        );
      else if (resultado.actualizado)
        setMensaje("Lista de clientes actualizada.");
    } finally {
      sincronizando.current = false;
      setSync(false);
    }
  };

  const asignar = async () => {
    const cliente_id = Number(clienteElegido || 0);
    if (!equipoActual || !cliente_id) {
      setFallo(
        `Selecciona un cliente para ${equipoActual?.nombre || "este equipo"}.`,
      );
      return;
    }
    setGuardando(equipoActual.id);
    setFallo("");
    setMensaje("");
    try {
      const r = await api("equipo_asignar", {
        id: equipoActual.id,
        cliente_id,
      });
      onNavigate(
        `/clientes/${cliente_id}/equipos/${equipoActual.id}?tab=configuracion`,
        { replace: true },
      );
      setMensaje(
        `Asignación guardada. ${r.copias_importadas} copia${r.copias_importadas === 1 ? "" : "s"} incorporada${r.copias_importadas === 1 ? "" : "s"}.`,
      );
      await cargar(true);
    } catch (e) {
      setFallo(e.message);
    } finally {
      setGuardando(null);
    }
  };

  const desasignar = async () => {
    if (!equipoActual) return;
    setGuardando(equipoActual.id);
    setFallo("");
    setMensaje("");
    try {
      const r = await api("equipo_desasignar", { id: equipoActual.id });
      onNavigate(
        `/clientes/sin-asignar/equipos/${equipoActual.id}?tab=configuracion`,
        { replace: true },
      );
      setMensaje(
        `Equipo desasignado. ${r.copias_desasignadas} copia${r.copias_desasignadas === 1 ? "" : "s"} actualizada${r.copias_desasignadas === 1 ? "" : "s"}.`,
      );
      await cargar(true);
    } catch (e) {
      setFallo(e.message);
    } finally {
      setGuardando(null);
    }
  };

  const desasignarSinSatbk = async () => {
    const cantidad = equiposClienteSinSatbk.length;
    if (!cantidad || desasignandoMasivo) return;
    if (
      !window.confirm(
        `Se desasignarán ${cantidad} equipo${cantidad === 1 ? "" : "s"} de clientes sin SATBK. Sus copias pasarán a “Sin asignar”. ¿Quieres continuar?`,
      )
    )
      return;
    setDesasignandoMasivo(true);
    setFallo("");
    setMensaje("");
    try {
      const resultado = await api("equipos_desasignar_sin_satbk", {});
      setMensaje(
        `${resultado.equipos} equipo${resultado.equipos === 1 ? "" : "s"} desasignado${resultado.equipos === 1 ? "" : "s"} y ${resultado.copias} copia${resultado.copias === 1 ? "" : "s"} actualizada${resultado.copias === 1 ? "" : "s"}.`,
      );
      await cargar(true);
      onNavigate("/clientes/sin-asignar", { replace: true });
    } catch (e) {
      setFallo(e.message);
    } finally {
      setDesasignandoMasivo(false);
    }
  };

  const vigilar = async (equipo, valor) => {
    setGuardando(equipo.id);
    setFallo("");
    try {
      await api("equipo_vigilar", { id: equipo.id, vigilar: valor });
      await cargar(true);
    } catch (e) {
      setFallo(e.message);
    } finally {
      setGuardando(null);
    }
  };

  const importarPendientes = async (equipoId) => {
    setGuardando(equipoId);
    setFallo("");
    setMensaje("");
    try {
      const r = await api("copias_importar_pendientes", {
        equipo_id: equipoId,
      });
      setMensaje(
        `${r.importadas} copia${r.importadas === 1 ? "" : "s"} importada${r.importadas === 1 ? "" : "s"}.`,
      );
      await cargar(true);
      await cargarPendientes();
    } catch (e) {
      setFallo(e.message);
    } finally {
      setGuardando(null);
    }
  };

  const actualizarHorario = (id, dias) => {
    const actualizar = (lista) =>
      lista.map((item) =>
        item.id === id ? { ...item, dias_copia: dias } : item,
      );
    cargaActual.current += 1;
    equiposActuales.current = actualizar(equiposActuales.current);
    setEquipos(actualizar);
  };

  const actualizarNombreEquipo = (id, nombre) => {
    const actualizar = (lista) =>
      lista.map((item) =>
        item.id === id ? { ...item, nombre, nombre_manual: 1 } : item,
      );
    cargaActual.current += 1;
    equiposActuales.current = actualizar(equiposActuales.current);
    setEquipos(actualizar);
  };

  const actualizarTipo = (id, tipo, tipoManual) => {
    const actualizar = (lista) =>
      lista.map((item) =>
        item.id === id ? { ...item, tipo, tipo_manual: tipoManual } : item,
      );
    cargaActual.current += 1;
    equiposActuales.current = actualizar(equiposActuales.current);
    setEquipos(actualizar);
  };

  const ejecutarAccionCopia = async (action, body) => {
    try {
      const respuesta = await api(action, body);
      const actualizadas = new Set(respuesta.actualizadas || []);
      const actualizar = (lista) =>
        lista.map((copia) => {
          if (copia.id === respuesta.copia.id) return respuesta.copia;
          if (actualizadas.has(copia.id))
            return {
              ...copia,
              estado: "OK",
              revisado: 1,
              seg: "cerrado",
              recordar: null,
            };
          return copia;
        });
      setHistorial(actualizar);
      setCopiaSeleccionada((actual) =>
        actual?.id === respuesta.copia.id ? respuesta.copia : actual,
      );
      return true;
    } catch (e) {
      alert(e.message);
      return false;
    }
  };
  const accionesCopia = {
    revisar: (id, desc) => ejecutarAccionCopia("revisar", { id, desc }),
    reabrir: (id) => ejecutarAccionCopia("reabrir", { id }),
    marcarOk: (id) => ejecutarAccionCopia("marcar_ok", { id }),
    seguimiento: (id, campos) =>
      ejecutarAccionCopia("seguimiento", { id, ...campos }),
    nota: (id, texto) => ejecutarAccionCopia("nota", { id, texto }),
  };

  const quitarFiltroCliente = (clave) => {
    if (clave === "busqueda") setBusqueda("");
    else if (clave === "satbk") setFiltroSatbk("satbk");
    else if (clave === "agente") setFiltroAgenteCliente("todos");
    else if (clave === "software") setSoftwareCliente("");
  };
  const limpiarFiltrosClientes = () => {
    setBusqueda("");
    setFiltroSatbk("satbk");
    setFiltroAgenteCliente("todos");
    setSoftwareCliente("");
  };
  const quitarFiltroEquipo = (clave) => {
    if (clave === "busqueda") setBusqueda("");
    else
      setFiltrosEquipo((actual) => ({
        ...actual,
        [clave]: clave === "agente" || clave === "copias" ? "todos" : "",
      }));
  };
  const limpiarFiltrosEquipo = () => {
    setBusqueda("");
    setFiltrosEquipo({
      orden: "nombre-az",
      agente: "todos",
      copias: "todos",
      tipo: "",
      software: "",
      desde: "",
      hasta: "",
    });
  };
  const abrirEquipoRelacionado = (otro) => {
    const grupo = otro.cliente_id
      ? `/clientes/${encodeURIComponent(String(otro.cliente_id))}`
      : "/clientes/sin-asignar";
    onNavigate(`${grupo}/equipos/${otro.id}`);
  };

  const maquinasVirtualesAgrupadas = [
    ...maquinasVirtuales.reduce((grupos, tarea) => {
      const nombre = tarea.maquina_virtual;
      if (!grupos.has(nombre)) grupos.set(nombre, []);
      grupos.get(nombre).push(tarea);
      return grupos;
    }, new Map()),
  ].map(([nombre, tareas]) => ({ nombre, tareas }));

  const ultimaCopiaFicha = equipoActual
    ? equipoActual.ultima_copia ||
      historial[0]?.fecha ||
      (historialFallo
        ? "No disponible"
        : cargandoHistorial
          ? "Consultando…"
          : "Sin historial de copias")
    : "";
  const ultimoInformeFicha = !equipoActual?.tiene_monitor
    ? "Sin agente"
    : cargandoMonitor
      ? "Consultando…"
      : falloMonitor
        ? "No disponible"
        : detalleMonitor?.monitor?.timestampUtc
          ? fechaLocal(detalleMonitor.monitor.timestampUtc)
          : "Sin informes";
  const configuracionFicha = equipoActual && (
    <>
      <section
        className="equipo-asignacion"
        aria-labelledby="titulo-asignacion-equipo"
      >
        <div className="equipo-asignacion-heading">
          <div>
            <h3 id="titulo-asignacion-equipo">Asignación de cliente</h3>
            <p>
              {equipoActual.cliente_id
                ? "Cliente actual y cambio de asignación."
                : "Elige el cliente destino."}
            </p>
          </div>
          {clienteAsignadoActual && (
            <span className="equipo-asignacion-actual">
              {clienteAsignadoActual.nombre}
            </span>
          )}
        </div>
        <div
          className="equipo-asignacion-reglas"
          aria-label="Resumen de asignación"
        >
          <span>
            <strong>Regla</strong>
            {equipoActual.tiene_copias
              ? "Solo clientes con SATBK"
              : "SATBK opcional"}
          </span>
          <span>
            <strong>Origen</strong>
            {equipoActual.tiene_copias ? "Copias recibidas" : "Sin copias"}
          </span>
          <span>
            <strong>Selección</strong>
            {clienteElegidoInfo
              ? `${clienteElegidoInfo.nombre} · ${clienteElegidoInfo.tiene_satbk ? "SATBK" : "Sin SATBK"}`
              : "Pendiente"}
          </span>
        </div>
        {asignacionSinSatbk && (
          <div className="estado-alertas compacto" role="status">
            <p>
              Asignación conservada: el cliente actual no tiene SATBK. Para
              cambiar, elige un cliente con SATBK.
            </p>
          </div>
        )}
        {equipoActual.tiene_copias && !clientesAsignables.length && (
          <div className="estado-alertas compacto" role="status">
            <p>
              No hay clientes con SATBK en el catálogo. Actualiza la lista de
              clientes antes de asignar este equipo.
            </p>
          </div>
        )}
        {!equipoActual.cliente_id && equipoSugerencia && (
          <p className="equipo-asignacion-sugerencia">
            Sugerencia: <strong>{equipoSugerencia.nombre}</strong>
          </p>
        )}
        <div className="equipo-asignacion-campos">
          <label htmlFor={`cliente-equipo-${equipoActual.id}`}>
            {equipoActual.cliente_id ? "Cambiar cliente" : "Buscar cliente"}
          </label>
          <SelectorCliente
            id={`cliente-equipo-${equipoActual.id}`}
            clientes={clientesAsignables}
            value={clienteElegido}
            onChange={(value) =>
              setAsignaciones((actual) => ({
                ...actual,
                [equipoActual.id]: value,
              }))
            }
            mostrarFiltros={!equipoActual.cliente_id}
            disabled={!clientesAsignables.length}
          />
          <button
            className="btn"
            disabled={
              guardando === equipoActual.id ||
              !clientesAsignables.length ||
              !hayCambioAsignacion
            }
            onClick={asignar}
          >
            {guardando === equipoActual.id
              ? "Guardando…"
              : !equipoActual.cliente_id && equipoSugerencia
                ? `Vincular con ${equipoSugerencia.nombre}`
                : equipoActual.cliente_id
                  ? "Cambiar cliente"
                  : "Asignar equipo"}
          </button>
          {equipoActual.cliente_id && (
            <button
              className="btn sec"
              disabled={guardando === equipoActual.id}
              onClick={desasignar}
            >
              {guardando === equipoActual.id ? "Guardando…" : "Desasignar"}
            </button>
          )}
        </div>
      </section>
      {admin && (
        <div className="equipo-editores">
          <NombreEquipoEditor
            equipo={equipoActual}
            admin={admin}
            onSaved={actualizarNombreEquipo}
          />
          <TipoEquipoEditor
            equipo={equipoActual}
            admin={admin}
            onSaved={actualizarTipo}
          />
        </div>
      )}
      {admin && (
        <CombinarEquipos
          equipo={equipoActual}
          equipos={equipos}
          onSaved={async (destino) => {
            setRevisionCombinacion((n) => n + 1);
            await cargar(true);
            await cargarHistorial(destino.id);
            const grupo = destino.cliente_id
              ? destino.cliente_id
              : "sin-asignar";
            onNavigate(
              `/clientes/${grupo}/equipos/${destino.id}?tab=configuracion`,
              { replace: true },
            );
          }}
        />
      )}
      {otrosMismoNombre.length > 0 && (
        <details className="equipo-coincidencias">
          <summary>
            {otrosMismoNombre.length} posible
            {otrosMismoNombre.length === 1 ? "" : "s"} duplicado
            {otrosMismoNombre.length === 1 ? "" : "s"} por nombre; comprobar
            antes de combinar
          </summary>
          <div>
            {otrosMismoNombre.map((otro) => (
              <button
                type="button"
                key={otro.id}
                onClick={() => abrirEquipoRelacionado(otro)}
              >
                <strong>{otro.nombre}</strong>
                <span>
                  {otro.cliente || "Sin asignar"} ·{" "}
                  {unir(
                    otro.software,
                    otro.programa,
                    otro.tipo ? TIPOS[otro.tipo] : null,
                  ) || "Sin tipo"}
                </span>
              </button>
            ))}
          </div>
        </details>
      )}
      {admin && (
        <button
          className="btn sec clientes-actualizar"
          type="button"
          disabled={sync}
          aria-busy={sync}
          onClick={sincronizar}
        >
          <Icon name="refresh" size={14} className={sync ? "fa-spin" : ""} />
          <span>{sync ? "Actualizando…" : "Actualizar clientes"}</span>
        </button>
      )}
    </>
  );
  const copiasFicha = equipoActual && (
    <div className="ficha-copias">
      {!!maquinasVirtualesAgrupadas.length && (
        <section
          className="historial-equipo"
          aria-labelledby="titulo-maquinas-virtuales"
        >
          <div className="historial-equipo-heading">
            <h3 id="titulo-maquinas-virtuales">Máquinas virtuales</h3>
            <span>{maquinasVirtualesAgrupadas.length}</span>
          </div>
          <p className="historial-vm-ayuda">
            Selecciona una máquina virtual para consultar su historial completo
            de copias.
          </p>
          <div className="maquinas-virtuales-grid">
            {maquinasVirtualesAgrupadas.map((vm) => (
              <button
                type="button"
                className="maquina-virtual-card maquina-virtual-card-clickable"
                key={vm.nombre}
                onClick={() => setMaquinaVirtualSeleccionada(vm.nombre)}
                aria-label={`Abrir historial de ${vm.nombre}`}
              >
                <strong>{vm.nombre}</strong>
                <div className="maquina-virtual-tareas">
                  {vm.tareas.map((tarea) => (
                    <div
                      className="maquina-virtual-tarea"
                      key={tarea.tarea || "sin-tarea"}
                    >
                      <span>{tarea.tarea || "Resultado"}</span>
                      <Tag c={tarea} />
                      <time>{tarea.fecha}</time>
                      <small>{tarea.total_copias} copias</small>
                      {tarea.desc_error && (
                        <span className="historial-equipo-error">
                          {tarea.codigo ? `${tarea.codigo} · ` : ""}
                          {tarea.desc_error}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <span className="maquina-virtual-abrir">
                  Ver historial completo <Icon name="arrow" size={13} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      <details className="equipo-vigilancia">
        <summary>
          <span>Avisos por falta de copias</span>
          <strong>
            {equipoActual.vigilar !== 0 ? "Activos" : "Desactivados"}
          </strong>
        </summary>
        <div className="equipo-vigilancia-contenido">
          <label className="equipo-vigilar">
            <input
              type="checkbox"
              checked={equipoActual.vigilar !== 0}
              disabled={guardando === equipoActual.id}
              onChange={(e) => vigilar(equipoActual, e.target.checked)}
            />{" "}
            Avisar si no llegan copias
          </label>
          {equipoActual.vigilar !== 0 && (
            <HorarioSemana equipo={equipoActual} onSaved={actualizarHorario} />
          )}
        </div>
      </details>
      {!maquinasVirtualesAgrupadas.length && (
        <section
          className="historial-equipo"
          aria-labelledby="titulo-historial-equipo"
        >
          <div className="historial-equipo-heading">
            <h3 id="titulo-historial-equipo">Historial de copias</h3>
            <span>
              {historial.length}
              {hayMasHistorial ? "+" : ""}
            </span>
          </div>
          {historial.length > 0 && (
            <div
              className="historial-vista-toggle"
              role="tablist"
              aria-label="Vista del historial"
            >
              <button
                type="button"
                role="tab"
                aria-selected={vistaHistorial === "lista"}
                className={vistaHistorial === "lista" ? "activo" : ""}
                onClick={() => setVistaHistorial("lista")}
              >
                Lista
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={vistaHistorial === "timeline"}
                className={vistaHistorial === "timeline" ? "activo" : ""}
                onClick={() => setVistaHistorial("timeline")}
              >
                Línea de tiempo
              </button>
            </div>
          )}
          {cargandoHistorial && !historial.length ? (
            <div className="mapeo-vacio">Cargando historial…</div>
          ) : historial.length ? (
            vistaHistorial === "lista" ? (
              <div className="historial-equipo-lista">
                {historial.map((copia) => (
                  <button
                    type="button"
                    className="historial-equipo-fila historial-equipo-boton"
                    key={copia.id}
                    onClick={() => setCopiaSeleccionada(copia)}
                    aria-label={`Ver detalle de la copia del ${copia.fecha}`}
                  >
                    <span className="historial-equipo-datos">
                      <time>{copia.fecha}</time>
                      {copia.tarea && (
                        <span className="historial-equipo-tarea">
                          {copia.tarea}
                        </span>
                      )}
                    </span>
                    <span className="historial-equipo-etiquetas">
                      {copia.maquina_virtual && (
                        <strong className="historial-equipo-vm">
                          VM: {copia.maquina_virtual}
                        </strong>
                      )}
                      <Tag c={copia} />
                    </span>
                    {copia.desc_error && (
                      <span className="historial-equipo-error">
                        {copia.codigo ? `${copia.codigo} · ` : ""}
                        {copia.desc_error}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <TimelineEquipo items={historial} />
            )
          ) : (
            !historialFallo && (
              <div className="mapeo-vacio">
                Todavía no hay copias registradas para este equipo.
              </div>
            )
          )}
          {historialFallo && (
            <div className="errbox" role="alert">
              {historialFallo}
              <button
                className="btn sec"
                onClick={() => cargarHistorial(equipoActual.id)}
              >
                Reintentar
              </button>
            </div>
          )}
          {hayMasHistorial && (
            <button
              className="btn sec"
              disabled={cargandoMas}
              onClick={() => {
                const ultima = historial[historial.length - 1];
                cargarHistorial(equipoActual.id, ultima, true);
              }}
            >
              {cargandoMas ? "Cargando…" : "Cargar copias anteriores"}
            </button>
          )}
        </section>
      )}
    </div>
  );
  const monitorFicha = equipoActual && (
    <MonitorDetalle
      equipo={equipoActual}
      datos={detalleMonitor}
      cargando={cargandoMonitor}
      error={falloMonitor}
      esAdmin={admin}
      clienteNombre={clienteAsignadoActual?.nombre || ""}
      eventos={
        <Eventos
          key={equipoActual.id}
          equipoId={equipoActual.id}
          equipoNombre={equipoActual.nombre}
          integrado
        />
      }
    />
  );

  return (
    <div className="clientes-page">
      <section
        className={`mapeo-panel${equipoActual ? " equipo-panel-detalle" : ""}`}
        aria-labelledby="titulo-mapeo"
      >
        <PageHeading
          id="titulo-mapeo"
          className={
            equipoActual
              ? `equipo-detalle-heading${equipoActual.tiene_monitor ? " con-rustdesk" : ""}`
              : ""
          }
          eyebrow={
            equipoActual
              ? "Equipo"
              : clienteActual
                ? "Cliente"
                : "Directorio de clientes"
          }
          title={
            equipoActual
              ? equipoActual.nombre
              : clienteActual
                ? clienteActual.nombre
                : "Clientes"
          }
          description={
            equipoActual ? (
              <span className="equipo-identidad-meta">
                <span>
                  {unir(
                    clienteAsignadoActual?.nombre ||
                      equipoActual.cliente ||
                      "Sin asignar",
                    equipoActual.programa,
                    equipoActual.software,
                    equipoActual.tipo ? TIPOS[equipoActual.tipo] : null,
                  ) || "Sin datos de identificación"}
                </span>
              </span>
            ) : clienteActual ? (
              `${equiposCliente.length} equipos · ${totalServidores} servidores`
            ) : (
              "Clientes, asignaciones y equipos."
            )
          }
          actions={
            equipoActual?.tiene_monitor ? (
              <RustDeskAcceso
                equipo={equipoActual}
                monitor={detalleMonitor?.monitor}
                admin={admin}
              />
            ) : clienteAbierto === "sin-satbk" && admin ? (
              <button
                className="btn danger"
                type="button"
                disabled={!equiposClienteSinSatbk.length || desasignandoMasivo}
                onClick={desasignarSinSatbk}
              >
                {desasignandoMasivo
                  ? "Desasignando…"
                  : `Desasignar ${equiposClienteSinSatbk.length} equipo${equiposClienteSinSatbk.length === 1 ? "" : "s"}`}
              </button>
            ) : (
              !equipoActual && (
                <div
                  className="mapeo-kpi"
                  aria-label={`${equiposSinAsignar.length} equipos sin asignar`}
                >
                  <strong>{equiposSinAsignar.length}</strong>
                  <span>sin asignar</span>
                </div>
              )
            )
          }
        />
        {!equipoActual && !clienteActual && (
          <BarraFiltros
            title="Filtrar clientes"
            search={{
              id: "clientes-buscar",
              value: busqueda,
              placeholder: "Buscar cliente…",
              onChange: (event) => setBusqueda(event.target.value),
            }}
            fields={[
              {
                id: "clientes-ordenar",
                label: "Ordenar",
                type: "select",
                value: ordenClientes,
                onChange: (event) => setOrdenClientes(event.target.value),
                options: [
                  ["az", "Nombre: A a Z"],
                  ["za", "Nombre: Z a A"],
                ],
              },
              {
                id: "clientes-agente",
                label: "Agente Monitor",
                type: "select",
                value: filtroAgenteCliente,
                onChange: (event) => setFiltroAgenteCliente(event.target.value),
                options: [
                  ["todos", "Cualquier estado"],
                  ["con", "Con agente"],
                  ["sin", "Sin agente"],
                ],
              },
              {
                id: "clientes-programa",
                label: "Programa de copia",
                type: "select",
                value: softwareCliente,
                onChange: (event) => setSoftwareCliente(event.target.value),
                options: [
                  ["", "Todos"],
                  ...softwaresEquipo.map((nombre) => [nombre, nombre]),
                ],
              },
            ]}
            actions={
              admin && (
                <button
                  className="btn sec clientes-actualizar"
                  type="button"
                  disabled={sync}
                  aria-busy={sync}
                  onClick={sincronizar}
                >
                  <Icon
                    name="refresh"
                    size={14}
                    className={sync ? "fa-spin" : ""}
                  />
                  <span>{sync ? "Actualizando…" : "Actualizar clientes"}</span>
                </button>
              )
            }
            count={`${clientesFiltrados.length} de ${clientes.length} clientes`}
            activeFilters={filtrosActivosClientes}
            onRemoveFilter={quitarFiltroCliente}
            onClear={limpiarFiltrosClientes}
          >
            <div
              className="cliente-filtros"
              role="group"
              aria-label="Filtrar clientes por tipo de SAT"
            >
              <span className="cliente-filtros-label">Tipo SAT</span>
              <div className="cliente-filtros-opciones">
                <button
                  type="button"
                  className={filtroSatbk === "satbk" ? "activo" : ""}
                  aria-pressed={filtroSatbk === "satbk"}
                  onClick={() => setFiltroSatbk("satbk")}
                >
                  Con SATBK <span>{clientesConSatbk.length}</span>
                </button>
                <button
                  type="button"
                  className={filtroSatbk === "sat18" ? "activo" : ""}
                  aria-pressed={filtroSatbk === "sat18"}
                  onClick={() => setFiltroSatbk("sat18")}
                >
                  Con SAT18 <span>{clientesConSat18.length}</span>
                </button>
                <button
                  type="button"
                  className={filtroSatbk === "ambos" ? "activo" : ""}
                  aria-pressed={filtroSatbk === "ambos"}
                  onClick={() => setFiltroSatbk("ambos")}
                >
                  Ambos{" "}
                  <span>
                    {
                      clientes.filter(
                        (cliente) => cliente.tiene_satbk && cliente.tiene_sat18,
                      ).length
                    }
                  </span>
                </button>
              </div>
            </div>
          </BarraFiltros>
        )}

        {clienteActual && !equipoActual && (
          <BarraFiltros
            title="Filtrar equipos"
            search={{
              id: "equipos-cliente-buscar",
              value: busqueda,
              placeholder: "Buscar equipo o software…",
              onChange: (event) => setBusqueda(event.target.value),
            }}
            fields={[
              {
                id: "equipos-ordenar",
                label: "Ordenar",
                type: "select",
                value: filtrosEquipo.orden,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    orden: event.target.value,
                  })),
                options: [
                  ["nombre-az", "Nombre: A a Z"],
                  ["nombre-za", "Nombre: Z a A"],
                  ["alta-reciente", "Alta: más reciente"],
                  ["alta-antigua", "Alta: más antigua"],
                  ["informe-reciente", "Último informe del agente"],
                ],
              },
              {
                id: "equipos-agente",
                label: "Agente Monitor",
                type: "select",
                value: filtrosEquipo.agente,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    agente: event.target.value,
                  })),
                options: [
                  ["todos", "Todos"],
                  ["con", "Con agente"],
                  ["sin", "Sin agente"],
                ],
              },
              {
                id: "equipos-copias",
                label: "Copias",
                type: "select",
                value: filtrosEquipo.copias,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    copias: event.target.value,
                  })),
                options: [
                  ["todos", "Todos"],
                  ["con", "Con copias"],
                  ["sin", "Sin copias"],
                ],
              },
              {
                id: "equipos-tipo",
                label: "Tipo de equipo",
                type: "select",
                value: filtrosEquipo.tipo,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    tipo: event.target.value,
                  })),
                options: [
                  ["", "Todos"],
                  ["usuario", "Usuario"],
                  ["servidor", "Servidor"],
                  ["programa", "Programa"],
                ],
              },
              {
                id: "equipos-programa",
                label: "Programa de copia",
                type: "select",
                value: filtrosEquipo.software,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    software: event.target.value,
                  })),
                options: [
                  ["", "Todos"],
                  ...softwaresEquipo.map((nombre) => [nombre, nombre]),
                ],
              },
              {
                id: "equipos-desde",
                label: "Alta desde",
                type: "date",
                value: filtrosEquipo.desde,
                max: filtrosEquipo.hasta || undefined,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    desde: event.target.value,
                  })),
              },
              {
                id: "equipos-hasta",
                label: "Alta hasta",
                type: "date",
                value: filtrosEquipo.hasta,
                min: filtrosEquipo.desde || undefined,
                onChange: (event) =>
                  setFiltrosEquipo((actual) => ({
                    ...actual,
                    hasta: event.target.value,
                  })),
              },
            ]}
            actions={
              <>
                {admin && (
                  <button
                    className="btn sec clientes-actualizar"
                    type="button"
                    disabled={sync}
                    aria-busy={sync}
                    onClick={sincronizar}
                  >
                    <Icon
                      name="refresh"
                      size={14}
                      className={sync ? "fa-spin" : ""}
                    />
                    <span>
                      {sync ? "Actualizando…" : "Actualizar clientes"}
                    </span>
                  </button>
                )}
              </>
            }
            count={`${equiposFiltrados.length} equipos`}
            activeFilters={filtrosActivosEquipos}
            onRemoveFilter={quitarFiltroEquipo}
            onClear={limpiarFiltrosEquipo}
          />
        )}

        {(ultimaLectura?.alerta || ultimaLectura?.ok === 0 || u?.ok === 0) && (
          <div className="estado-alertas" role="status">
            {ultimaLectura?.alerta && (
              <p>
                No se reciben avisos de copias desde hace{" "}
                {ultimaLectura.horas_desde ?? "más de"} h.
              </p>
            )}
            {!ultimaLectura?.alerta && ultimaLectura?.ok === 0 && (
              <p>La última recepción de copias terminó con errores.</p>
            )}
            {u?.ok === 0 && (
              <details>
                <summary>Falló la sincronización de clientes</summary>
                {u.mensaje && <p>{u.mensaje}</p>}
              </details>
            )}
          </div>
        )}
        {fallo && (
          <div className="errbox" role="alert">
            {fallo}{" "}
            <button className="btn sec" onClick={() => cargar()}>
              Reintentar
            </button>
          </div>
        )}
        {mensaje && (
          <div className="okmsg" role="status">
            {mensaje}
          </div>
        )}
        {sync && (
          <span className="sr-only" role="status" aria-live="polite">
            Actualizando los clientes.
          </span>
        )}
        {admin && cat && !cat.configurado && (
          <div className="errbox">
            La API de clientes no está configurada en{" "}
            <code>config/config.php</code>.
          </div>
        )}
        {cargando && !equipos.length && !cat ? (
          <div className="mapeo-vacio">Cargando clientes…</div>
        ) : (
          <>
            {!clienteActual && !equipoActual && (
              <>
                {admin && (
                  <CombinarDuplicados
                    equipos={equipos}
                    onFinished={async () => {
                      setRevisionCombinacion((n) => n + 1);
                      await cargar(true);
                    }}
                  />
                )}
                {clientesFiltrados.length ||
                (!filtrosActivosClientes.length &&
                  (equiposSinAsignar.length ||
                    equiposClienteSinSatbk.length ||
                    equiposClienteInactivo.length)) ? (
                  <TarjetasClientes
                    items={paginaClientes.items}
                    equiposPorCliente={equiposPorCliente}
                    mostrarPendientes={!filtrosActivosClientes.length}
                    equiposSinAsignar={equiposSinAsignar}
                    equiposClienteInactivo={equiposClienteInactivo}
                    onAbrir={(ruta) => {
                      onNavigate(ruta);
                      setBusqueda("");
                    }}
                  />
                ) : (
                  <div className="mapeo-vacio">
                    {cargando
                      ? "Cargando clientes y equipos…"
                      : fallo
                        ? "No se pudieron cargar los clientes y equipos."
                        : filtrosActivosClientes.length
                          ? "Ningún cliente coincide con los filtros seleccionados."
                          : "No hay clientes ni equipos para mostrar."}
                  </div>
                )}
                <Paginacion
                  total={clientesFiltrados.length}
                  pagina={paginaClientes.page}
                  paginas={paginaClientes.pageCount}
                  porPagina={paginaClientes.pageSize}
                  onCambiar={paginaClientes.setPage}
                  etiqueta="clientes"
                />
                {admin && copiasPendientes.length > 0 && (
                  <details className="copias-pendientes-importar" open>
                    <summary>
                      Copias pendientes de importar (
                      {copiasPendientes.reduce((a, e) => a + e.pendientes, 0)})
                    </summary>
                    <div className="copias-pendientes-lista">
                      {copiasPendientes.map((eq) => (
                        <div key={eq.id} className="copias-pendiente-fila">
                          <span>
                            <strong>{eq.nombre}</strong> ·{" "}
                            {eq.cliente || "Sin asignar"} · {eq.pendientes}{" "}
                            copia{eq.pendientes === 1 ? "" : "s"}
                          </span>
                          <button
                            className="btn sec"
                            disabled={guardando === eq.id}
                            onClick={() => importarPendientes(eq.id)}
                          >
                            {guardando === eq.id ? "Importando…" : "Importar"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}

            {clienteActual && !equipoActual && (
              <>
                {equiposFiltrados.length ? (
                  <ListaEquiposCliente
                    equipos={paginaEquipos.items}
                    clienteId={clienteAbierto}
                    onAbrir={onNavigate}
                  />
                ) : (
                  <div className="mapeo-vacio">
                    {cargando
                      ? "Cargando equipos…"
                      : fallo
                        ? "No se pudieron cargar los equipos."
                        : filtrosActivosEquipos.length
                          ? "Ningún equipo coincide con los filtros seleccionados."
                          : clienteAbierto === "sin-satbk"
                            ? "No hay equipos asignados a clientes sin SATBK."
                            : clienteAbierto === "sin-asignar"
                              ? "No hay equipos sin asignar."
                              : "Este cliente todavía no tiene equipos asociados."}
                  </div>
                )}
                <Paginacion
                  total={equiposFiltrados.length}
                  pagina={paginaEquipos.page}
                  paginas={paginaEquipos.pageCount}
                  porPagina={paginaEquipos.pageSize}
                  onCambiar={paginaEquipos.setPage}
                  etiqueta="equipos"
                />
              </>
            )}

            {equipoActual && (
              <FichaEquipo
                key={equipoActual.id}
                equipo={equipoActual}
                pestana={pestana}
                onCambiar={(tab) =>
                  onNavigate(
                    `/clientes/${encodeURIComponent(String(clienteAbierto))}/equipos/${equipoActual.id}${tab === "resumen" ? "" : `?tab=${tab}`}`,
                    { replace: true },
                  )
                }
                ultimaCopia={ultimaCopiaFicha}
                ultimoInforme={ultimoInformeFicha}
                copias={copiasFicha}
                monitor={monitorFicha}
                configuracion={configuracionFicha}
                datosMonitor={detalleMonitor}
                cargandoMonitor={cargandoMonitor}
                errorMonitor={falloMonitor}
              />
            )}
          </>
        )}
      </section>
      {copiaSeleccionada && (
        <Detalle
          modo="dialog"
          c={copiaSeleccionada}
          onClose={cerrarDetalleCopia}
          onRevisar={accionesCopia.revisar}
          onReabrir={accionesCopia.reabrir}
          onMarcarOk={accionesCopia.marcarOk}
          onSeg={accionesCopia.seguimiento}
          onNote={accionesCopia.nota}
          onAbrirEquipo={
            equipoAbierto
              ? null
              : (copia) => {
                  setCopiaSeleccionada(null);
                  const cliente =
                    copia.cliente_id || clienteAbierto || "sin-asignar";
                  onNavigate(
                    `/clientes/${encodeURIComponent(String(cliente))}/equipos/${copia.equipo_id}`,
                  );
                }
          }
        />
      )}
      {maquinaVirtualSeleccionada && equipoActual && (
        <HistorialMaquinaVirtual
          equipoId={equipoActual.id}
          equipoNombre={equipoActual.nombre}
          nombre={maquinaVirtualSeleccionada}
          onClose={() => setMaquinaVirtualSeleccionada(null)}
          onSelectCopy={(copia) => {
            setMaquinaVirtualSeleccionada(null);
            setCopiaSeleccionada(copia);
          }}
        />
      )}
    </div>
  );
}
