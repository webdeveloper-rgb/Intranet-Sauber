/**
 * Convierte la URL del navegador en estado de vista y construye enlaces respetando base href.
 */
function basePath() {
  const href =
    document.querySelector("base")?.href || `${window.location.origin}/`;
  return new URL(href).pathname.replace(/\/$/, "");
}

export function rutaHref(path) {
  const base = basePath();
  return `${base}${path.startsWith("/") ? path : `/${path}`}` || "/";
}

export function leerRuta() {
  const base = basePath();
  let path = window.location.pathname;
  if (base && path.startsWith(`${base}/`)) path = path.slice(base.length);
  else if (path === base) path = "/";

  const partes = path
    .split("/")
    .filter(Boolean)
    .map((parte) => {
      try {
        return decodeURIComponent(parte);
      } catch {
        return parte;
      }
    });

  if (partes[0] === "copias") {
    const copiaId = /^\d+$/.test(partes[1] || "") ? Number(partes[1]) : null;
    return {
      vista: "copias",
      clienteId: null,
      equipoId: null,
      copiaId,
      path: copiaId ? `/copias/${copiaId}` : "/copias",
    };
  }

  if (partes[0] === "equipos") {
    const equipoId = /^\d+$/.test(partes[1] || "") ? Number(partes[1]) : null;
    const params = new URLSearchParams(window.location.search);
    const filtros = Object.fromEntries(
      ["q", "cliente", "tipo", "estado", "agente", "copias", "orden"].map(
        (key) => [key, params.get(key) || ""],
      ),
    );
    const query = new URLSearchParams(
      Object.entries(filtros).filter(([, value]) => value),
    ).toString();
    return {
      vista: equipoId ? "ficha-equipo" : "equipos",
      clienteId: null,
      equipoId,
      copiaId: null,
      filtros,
      path: equipoId
        ? `/equipos/${equipoId}`
        : `/equipos${query ? `?${query}` : ""}`,
    };
  }

  if (partes[0] === "servidores") {
    const servidorId = /^\d+$/.test(partes[1] || "") ? Number(partes[1]) : null;
    const params = new URLSearchParams(window.location.search);
    const filtros = Object.fromEntries(
      ["q", "cliente", "estado", "agente", "copias", "orden"].map((key) => [
        key,
        params.get(key) || "",
      ]),
    );
    const query = new URLSearchParams(
      Object.entries(filtros).filter(([, value]) => value),
    ).toString();
    return {
      vista: "servidores",
      clienteId: null,
      equipoId: servidorId,
      copiaId: null,
      filtros,
      path: servidorId
        ? `/servidores/${servidorId}`
        : `/servidores${query ? `?${query}` : ""}`,
    };
  }

  // Canonicaliza enlaces antiguos sin romper marcadores guardados.
  if (partes[0] === "inicio") {
    const equipoId =
      partes[1] === "equipos" && /^\d+$/.test(partes[2] || "")
        ? Number(partes[2])
        : null;
    return {
      vista: "inicio",
      clienteId: null,
      equipoId,
      copiaId: null,
      path: equipoId ? `/equipos/${equipoId}` : "/",
    };
  }

  if (partes[0] === "informes") {
    return {
      vista: "informes",
      clienteId: null,
      equipoId: null,
      copiaId: null,
      path: "/informes",
    };
  }

  if (partes[0] === "por-clasificar") {
    return {
      vista: "por-clasificar",
      clienteId: null,
      equipoId: null,
      copiaId: null,
      path: "/por-clasificar",
    };
  }

  if (partes[0] === "clientes") {
    const cliente = partes[1] || null;
    const equipo =
      partes[2] === "equipos" && /^\d+$/.test(partes[3] || "")
        ? Number(partes[3])
        : null;
    if (!cliente)
      return {
        vista: "equipos",
        clienteId: null,
        equipoId: null,
        filtros: {},
        path: "/equipos",
      };
    if (
      ["sin-asignar", "sin-satbk", "cliente-inactivo"].includes(cliente) ||
      /^\d+$/.test(cliente)
    ) {
      const clienteId = /^\d+$/.test(cliente) ? Number(cliente) : cliente;
      const pathCliente = `/clientes/${encodeURIComponent(cliente)}`;
      const tabSolicitada = new URLSearchParams(window.location.search).get(
        "tab",
      );
      const tab = ["monitor", "eventos"].includes(tabSolicitada)
        ? "diagnostico"
        : tabSolicitada;
      const copia = new URLSearchParams(window.location.search).get("copia");
      const pestana =
        equipo && ["copias", "diagnostico", "configuracion"].includes(tab)
          ? tab
          : "resumen";
      const copiaId =
        equipo && pestana === "copias" && /^\d+$/.test(copia || "")
          ? Number(copia)
          : null;
      if (!equipo) {
        return {
          vista: "equipos",
          clienteId: null,
          equipoId: null,
          copiaId: null,
          filtros: {
            q: "",
            cliente: String(clienteId),
            tipo: "",
            estado: "",
            agente: "",
            copias: "",
            orden: "",
          },
          path: `/equipos?cliente=${encodeURIComponent(String(clienteId))}`,
        };
      }
      return {
        vista: "clientes",
        clienteId,
        equipoId: equipo,
        pestana,
        copiaId,
        path: equipo
          ? `${pathCliente}/equipos/${equipo}${pestana === "resumen" ? "" : `?tab=${pestana}${copiaId ? `&copia=${copiaId}` : ""}`}`
          : pathCliente,
      };
    }
    return {
      vista: "clientes",
      clienteId: null,
      equipoId: null,
      path: "/clientes",
    };
  }

  if (partes[0] === "eventos") {
    const parametroEquipo = new URLSearchParams(window.location.search).get(
      "equipo_id",
    );
    const candidatoEquipo =
      parametroEquipo && /^\d+$/.test(parametroEquipo)
        ? Number(parametroEquipo)
        : null;
    const equipoId =
      Number.isSafeInteger(candidatoEquipo) && candidatoEquipo > 0
        ? candidatoEquipo
        : null;
    return {
      vista: "eventos",
      clienteId: null,
      equipoId,
      copiaId: null,
      path: equipoId ? `/eventos?equipo_id=${equipoId}` : "/eventos",
    };
  }

  if (!partes.length)
    return {
      vista: "inicio",
      clienteId: null,
      equipoId: null,
      copiaId: null,
      path: "/",
    };
  return {
    vista: "inicio",
    clienteId: null,
    equipoId: null,
    copiaId: null,
    path: "/",
  };
}
