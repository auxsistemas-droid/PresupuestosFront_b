import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
  Bell,
  CalendarDays,
  KeyRound,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import api from "@/api/axios";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const moneda = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 2,
});

const COLORES = {
  rose: {
    barra: "bg-rose-500",
    chip: "bg-rose-100 text-rose-800",
    punto: "bg-rose-500",
  },
  amber: {
    barra: "bg-amber-500",
    chip: "bg-amber-100 text-amber-800",
    punto: "bg-amber-500",
  },
  emerald: {
    barra: "bg-emerald-500",
    chip: "bg-emerald-100 text-emerald-800",
    punto: "bg-emerald-500",
  },
  slate: {
    barra: "bg-slate-400",
    chip: "bg-slate-100 text-slate-700",
    punto: "bg-slate-400",
  },
};

const selectClass =
  "w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600";

const RECORDATORIOS_DEFAULT = {
  60: true,
  30: true,
  7: true,
};

const FORM_VACIO = {
  IdTipo: "",
  IdDepartamento: "",
  Nombre: "",
  Referencia: "",
  Proveedor: "",
  Cantidad: 1,
  Costo: "",
  FechaInicio: "",
  FechaFin: "",
  Observaciones: "",
};

const Toast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
});

// ---- Helpers ----
const extraerLista = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const mensajeError = (err, fb) => {
  const m = err?.response?.data?.message;
  if (Array.isArray(m)) return m.join("\n");
  if (typeof m === "string" && m.trim()) return m;
  return err?.response?.data?.error || fb;
};

const normalizarTexto = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const isoFecha = (valor) => {
  if (!valor) return "";
  const match = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(y, m - 1, d);
  if (
    check.getFullYear() !== y ||
    check.getMonth() !== m - 1 ||
    check.getDate() !== d
  ) {
    return "";
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
};

const hoyUTC = () => {
  const h = new Date();
  return Date.UTC(h.getFullYear(), h.getMonth(), h.getDate());
};

const isoAUTC = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

const diasHasta = (fechaStr) => {
  const finISO = isoFecha(fechaStr);
  if (!finISO) return null;
  return Math.round((isoAUTC(finISO) - hoyUTC()) / 86400000);
};

const fmtFecha = (s) => {
  const iso = isoFecha(s);
  if (!iso) return "Sin fecha";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const totalItem = (it) => {
  const cantidad = Number(it?.Cantidad ?? 1);
  const costo = Number(it?.Costo ?? 0);
  if (!Number.isFinite(cantidad) || !Number.isFinite(costo)) return 0;
  return cantidad * costo;
};

const leerRecordatorios = (key) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return RECORDATORIOS_DEFAULT;
    const parsed = JSON.parse(raw);
    return {
      60: typeof parsed?.[60] === "boolean" ? parsed[60] : true,
      30: typeof parsed?.[30] === "boolean" ? parsed[30] : true,
      7: typeof parsed?.[7] === "boolean" ? parsed[7] : true,
    };
  } catch {
    return RECORDATORIOS_DEFAULT;
  }
};

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================
export default function RenovacionLicencias() {
  const { user } = useAuth();
  const storageKey = `licencias_recordatorios_${user?.Id_Usuario ?? user?.id ?? "default"}`;

  const [licencias, setLicencias] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [departamentos, setDepartamentos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [recordatorios, setRecordatorios] = useState(() =>
    leerRecordatorios(storageKey),
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [swalAbierto, setSwalAbierto] = useState(false);
  const [editando, setEditando] = useState(null); // null = crear, objeto = renovar/editar
  const [eliminando, setEliminando] = useState(false);

  const alertaInicialMostrada = useRef(false);
  const anioActual = new Date().getFullYear();

  useEffect(() => {
    setRecordatorios(leerRecordatorios(storageKey));
  }, [storageKey]);

  const mostrarSwal = useCallback(async (options) => {
    setSwalAbierto(true);
    await new Promise((r) => setTimeout(r, 50));
    try {
      return await Swal.fire(options);
    } finally {
      setSwalAbierto(false);
    }
  }, []);

  const cargarLicencias = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setLoading(true);
    try {
      const res = await api.get("/licencias");
      setLicencias(extraerLista(res.data));
    } catch (err) {
      if (err?.response?.status !== 401) {
        Swal.fire(
          "Error",
          mensajeError(err, "No se pudieron cargar las licencias"),
          "error",
        );
      }
    } finally {
      if (!silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;
    cargarLicencias();

    api
      .get("/licencias/tipos")
      .then((r) => {
        if (!activo) return;
        setTipos(
          extraerLista(r.data).sort((a, b) =>
            String(a?.Nombre || "").localeCompare(
              String(b?.Nombre || ""),
              "es",
            ),
          ),
        );
      })
      .catch((err) => {
        if (activo && err?.response?.status !== 401) {
          Toast.fire({
            icon: "error",
            title: mensajeError(err, "No se pudieron cargar los tipos"),
          });
        }
      });

    api
      .get("/departamento")
      .then((r) => {
        if (!activo) return;
        setDepartamentos(
          extraerLista(r.data).sort((a, b) =>
            String(a?.Nombre || "").localeCompare(
              String(b?.Nombre || ""),
              "es",
            ),
          ),
        );
      })
      .catch((err) => {
        if (activo && err?.response?.status !== 401) {
          Toast.fire({
            icon: "error",
            title: mensajeError(err, "No se pudieron cargar los departamentos"),
          });
        }
      });

    return () => {
      activo = false;
    };
  }, [cargarLicencias]);

  useEffect(() => {
    if (loading || alertaInicialMostrada.current || licencias.length === 0) {
      return;
    }
    alertaInicialMostrada.current = true;

    const umbralesActivos = [7, 30, 60].filter((d) => recordatorios[d]);
    if (umbralesActivos.length === 0) return;

    const mayorUmbral = Math.max(...umbralesActivos);
    const proximas = licencias.filter((l) => {
      const d = diasHasta(l.FechaFin);
      return d !== null && d >= 0 && d <= mayorUmbral;
    });

    if (proximas.length > 0) {
      Toast.fire({
        icon: "info",
        title: `${proximas.length} ${proximas.length === 1 ? "licencia vence" : "licencias vencen"} en los próximos ${mayorUmbral} días`,
      });
    }
  }, [loading, licencias, recordatorios]);

  const toggleRecordatorio = (dias) => {
    setRecordatorios((prev) => {
      const activo = !prev[dias];
      const next = { ...prev, [dias]: activo };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignorar si localStorage no está disponible
      }

      if (activo) {
        const coincidencias = licencias.filter((l) => {
          const d = diasHasta(l.FechaFin);
          return d !== null && d >= 0 && d <= dias;
        }).length;

        if (coincidencias > 0) {
          Toast.fire({
            icon: "info",
            title: `${coincidencias} ${coincidencias === 1 ? "licencia vence" : "licencias vencen"} en ${dias} días o menos`,
          });
        }
      }

      return next;
    });
  };

  const { tiposPorId, deptosPorId } = useMemo(() => {
    const tMap = {};
    tipos.forEach((t) => {
      tMap[String(t.IdTipo)] = t.Nombre;
    });
    const dMap = {};
    departamentos.forEach((d) => {
      dMap[String(d.Id_departamento)] = d.Nombre;
    });
    return { tiposPorId: tMap, deptosPorId: dMap };
  }, [tipos, departamentos]);

  // Enriquecer con días restantes, filtrar y agrupar
  const { grupos, proximo, gastoAnio, conCostoAnio } = useMemo(() => {
    const q = normalizarTexto(busqueda);
    const conDias = licencias.map((l) => ({
      ...l,
      dias: diasHasta(l.FechaFin),
      tipo: l.tipo?.Nombre
        ? l.tipo
        : tiposPorId[String(l.IdTipo)]
          ? { Nombre: tiposPorId[String(l.IdTipo)] }
          : l.tipo,
      departamento: l.departamento?.Nombre
        ? l.departamento
        : deptosPorId[String(l.IdDepartamento)]
          ? { Nombre: deptosPorId[String(l.IdDepartamento)] }
          : l.departamento,
    }));

    const filtradas = conDias
      .filter((l) =>
        !q
          ? true
          : [
              l.Nombre,
              l.Proveedor,
              l.Referencia,
              l.Observaciones,
              l.tipo?.Nombre,
              l.departamento?.Nombre,
            ]
              .filter(Boolean)
              .some((v) => normalizarTexto(v).includes(q)),
      )
      .sort((a, b) => (a.dias ?? 99999) - (b.dias ?? 99999));

    const defs = [
      { titulo: "Vencidas", tono: "rose", test: (d) => d !== null && d < 0 },
      {
        titulo: "Vencen en menos de 30 días",
        tono: "rose",
        test: (d) => d !== null && d >= 0 && d <= 30,
      },
      {
        titulo: "Vencen este trimestre",
        tono: "amber",
        test: (d) => d !== null && d > 30 && d <= 90,
      },
      {
        titulo: "Más adelante",
        tono: "emerald",
        test: (d) => d !== null && d > 90,
      },
      {
        titulo: "Sin fecha de vencimiento",
        tono: "slate",
        test: (d) => d === null,
      },
    ];

    const gruposActivos = defs
      .map((g) => ({ ...g, items: filtradas.filter((it) => g.test(it.dias)) }))
      .filter((g) => g.items.length > 0);

    // Métricas globales (sobre todas las licencias, sin filtro de búsqueda)
    const ordenadasConFecha = conDias
      .filter((l) => l.dias !== null)
      .sort((a, b) => a.dias - b.dias);
    const prox =
      ordenadasConFecha.find((l) => l.dias >= 0) ||
      ordenadasConFecha[0] ||
      null;

    const delAnio = conDias.filter((l) =>
      isoFecha(l.FechaFin).startsWith(`${anioActual}-`),
    );
    const gasto = delAnio.reduce((acc, l) => acc + totalItem(l), 0);
    const cantCosto = delAnio.filter((l) => totalItem(l) > 0).length;

    return {
      grupos: gruposActivos,
      proximo: prox,
      gastoAnio: gasto,
      conCostoAnio: cantCosto,
    };
  }, [licencias, busqueda, anioActual, tiposPorId, deptosPorId]);

  const abrirCrear = () => {
    setEditando(null);
    setModalOpen(true);
  };

  const abrirRenovar = (item) => {
    setEditando(item);
    setModalOpen(true);
  };

  const handleEliminar = async (item) => {
    if (eliminando) return;
    setSwalAbierto(true);
    await new Promise((r) => setTimeout(r, 50));

    try {
      const r = await Swal.fire({
        title: "¿Eliminar registro?",
        text: `Se eliminará "${item.Nombre}".`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Sí, eliminar",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#e11d48",
      });

      if (!r.isConfirmed) return;

      setEliminando(true);
      await api.delete(`/licencias/${item.IdGasto}`);
      setModalOpen(false);
      setLicencias((prev) => prev.filter((l) => l.IdGasto !== item.IdGasto));
      Swal.fire("Eliminado", "Registro eliminado correctamente", "success");
      cargarLicencias({ silencioso: true });
    } catch (err) {
      await Swal.fire(
        "Error",
        mensajeError(err, "No se pudo eliminar"),
        "error",
      );
    } finally {
      setEliminando(false);
      setSwalAbierto(false);
    }
  };

  const handleTipoCreado = (nuevo) => {
    setTipos((prev) => {
      if (prev.some((t) => String(t.IdTipo) === String(nuevo.IdTipo))) {
        return prev;
      }
      return [...prev, nuevo].sort((a, b) =>
        String(a?.Nombre || "").localeCompare(String(b?.Nombre || ""), "es"),
      );
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-9">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-700 text-white">
              <KeyRound size={17} />
            </div>
            <h1 className="text-lg font-semibold text-slate-900">
              Renovación de licencias
            </h1>
          </div>
          <button
            onClick={abrirCrear}
            className="bg-sky-800 hover:bg-indigo-900 text-white font-semibold shadow-lg shadow-indigo-600/20 rounded-full px-3 py-3 flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
          >
            <Plus size={16} /> Agregar licencia
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 py-8 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <div className="mb-6 flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
            <Search size={16} className="text-slate-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              placeholder="Buscar por nombre, proveedor, tipo o referencia"
            />
          </div>

          {loading ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Cargando licencias...
            </p>
          ) : grupos.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
              {busqueda
                ? "No hay coincidencias con tu búsqueda."
                : "Aún no hay licencias registradas."}
            </p>
          ) : (
            grupos.map((g) => (
              <div key={g.titulo} className="mb-8">
                <div className="flex items-center gap-2 border-b border-slate-300 pb-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${COLORES[g.tono].punto}`}
                  />
                  <h2 className="font-semibold text-slate-900">{g.titulo}</h2>
                  <span className="text-sm text-slate-500">
                    ({g.items.length})
                  </span>
                </div>
                <ul className="divide-y divide-slate-200">
                  {g.items.map((it) => (
                    <Fila
                      key={it.IdGasto}
                      item={it}
                      tono={g.tono}
                      onRenovar={() => abrirRenovar(it)}
                    />
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl bg-sky-900 p-6 text-white">
            <p className="text-sm text-sky-200">Próximo vencimiento</p>
            {proximo ? (
              <>
                <p className="mt-1 text-4xl font-semibold">
                  {proximo.dias < 0
                    ? `Vencida (${Math.abs(proximo.dias)}d)`
                    : proximo.dias === 0
                      ? "Hoy"
                      : `${proximo.dias} días`}
                </p>
                <p className="mt-2 text-sm text-sky-100">
                  {proximo.Nombre} · {fmtFecha(proximo.FechaFin)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-sky-100">
                Sin vencimientos programados
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex items-center gap-2">
              <Bell size={16} className="text-slate-500" />
              <h2 className="font-semibold text-slate-900">Recordatorios</h2>
            </div>
            <ul className="space-y-3 text-sm">
              {[60, 30, 7].map((d) => {
                const activo = recordatorios[d];
                return (
                  <li key={d} className="flex items-center justify-between">
                    <span>{d} días antes</span>
                    <button
                      type="button"
                      onClick={() => toggleRecordatorio(d)}
                      className={`h-5 w-9 rounded-full p-0.5 transition-colors ${activo ? "bg-sky-700" : "bg-slate-300"}`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-white transition-transform ${activo ? "translate-x-4" : "translate-x-0"}`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-3 flex items-center gap-2">
              <CalendarDays size={16} className="text-slate-500" />
              <h2 className="font-semibold text-slate-900">
                Gasto por renovar en {anioActual}
              </h2>
            </div>
            <p className="text-2xl font-semibold text-slate-900 tabular-nums">
              {moneda.format(gastoAnio)}
            </p>
            <p className="text-sm text-slate-500">
              {conCostoAnio}{" "}
              {conCostoAnio === 1
                ? "licencia con costo pendiente"
                : "licencias con costo pendientes"}
            </p>
          </div>
        </aside>
      </main>

      <ModalLicencia
        open={modalOpen}
        pausado={swalAbierto}
        onOpenChange={setModalOpen}
        editando={editando}
        eliminando={eliminando}
        tipos={tipos}
        departamentos={departamentos}
        deptoDefault={user?.Id_Departamento ?? ""}
        mostrarSwal={mostrarSwal}
        onTipoCreado={handleTipoCreado}
        onGuardado={() => cargarLicencias({ silencioso: true })}
        onEliminar={handleEliminar}
      />
    </div>
  );
}

// ============================================================================
// FILA DE LICENCIA
// ============================================================================
function Fila({ item, tono, onRenovar }) {
  const c = COLORES[tono];
  const iniISO = isoFecha(item.FechaInicio);
  const finISO = isoFecha(item.FechaFin);

  let progreso = 0;
  if (item.dias === null) {
    progreso = 0;
  } else if (item.dias <= 0) {
    progreso = 100;
  } else if (iniISO && finISO && finISO > iniISO) {
    const total = isoAUTC(finISO) - isoAUTC(iniISO);
    const transcurrido = hoyUTC() - isoAUTC(iniISO);
    progreso = Math.min(100, Math.max(6, (transcurrido / total) * 100));
  } else {
    progreso = Math.max(6, 100 - Math.min(item.dias, 180) / 1.8);
  }

  const importe = totalItem(item);

  return (
    <li className="grid grid-cols-12 items-center gap-4 py-4">
      <div className="col-span-12 sm:col-span-5">
        <p className="font-medium text-slate-900">{item.Nombre}</p>
        <p className="text-sm text-slate-500">
          {[
            item.Proveedor,
            item.tipo?.Nombre,
            importe > 0 ? moneda.format(importe) : "Sin costo",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="col-span-6 sm:col-span-3">
        <div className="h-1.5 w-full rounded-full bg-slate-200">
          <div
            className={`h-1.5 rounded-full ${c.barra}`}
            style={{ width: `${progreso}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">{fmtFecha(item.FechaFin)}</p>
      </div>
      <div className="col-span-3 sm:col-span-2">
        <span
          className={`rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ${c.chip}`}
        >
          {item.dias === null
            ? "Sin fecha"
            : item.dias < 0
              ? `Hace ${Math.abs(item.dias)}d`
              : item.dias === 0
                ? "Hoy"
                : `${item.dias} días`}
        </span>
      </div>
      <div className="col-span-3 text-right sm:col-span-2">
        <button
          onClick={onRenovar}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600"
        >
          Renovar
        </button>
      </div>
    </li>
  );
}

// ============================================================================
// MODAL CREAR / RENOVAR LICENCIA
// ============================================================================
function ModalLicencia({
  open,
  pausado,
  onOpenChange,
  editando,
  eliminando,
  tipos,
  departamentos,
  deptoDefault,
  mostrarSwal,
  onTipoCreado,
  onGuardado,
  onEliminar,
}) {
  const [form, setForm] = useState(FORM_VACIO);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      editando
        ? {
            IdTipo: String(editando.IdTipo ?? ""),
            IdDepartamento: String(editando.IdDepartamento ?? ""),
            Nombre: editando.Nombre ?? "",
            Referencia: editando.Referencia ?? "",
            Proveedor: editando.Proveedor ?? "",
            Cantidad: editando.Cantidad ?? 1,
            Costo:
              editando.Costo !== null && editando.Costo !== undefined
                ? String(editando.Costo)
                : "",
            FechaInicio: isoFecha(editando.FechaInicio),
            FechaFin: isoFecha(editando.FechaFin),
            Observaciones: editando.Observaciones ?? "",
          }
        : { ...FORM_VACIO, IdDepartamento: String(deptoDefault || "") },
    );
  }, [open, editando, deptoDefault]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleOpenChange = (nextOpen) => {
    if (pausado || saving || eliminando) return;
    onOpenChange(nextOpen);
  };

  const crearNuevoTipo = async () => {
    if (saving || eliminando) return;

    const { value: nombre } = await mostrarSwal({
      title: "Nuevo tipo de gasto / licencia",
      input: "text",
      inputPlaceholder: "Ej. Licencia, Dominio, Servicio, Predial...",
      showCancelButton: true,
      confirmButtonText: "Guardar",
      cancelButtonText: "Cancelar",
    });

    const limpio = nombre?.trim();
    if (!limpio) return;

    const existente = tipos.find(
      (t) => normalizarTexto(t.Nombre) === normalizarTexto(limpio),
    );
    if (existente) {
      set("IdTipo", String(existente.IdTipo));
      return;
    }

    try {
      const res = await api.post("/licencias/tipos", { Nombre: limpio });
      const nuevo = res.data?.data ?? res.data;
      if (nuevo?.IdTipo !== undefined) {
        onTipoCreado(nuevo);
        set("IdTipo", String(nuevo.IdTipo));
      }
    } catch (err) {
      await mostrarSwal({
        title: "Error",
        text: mensajeError(err, "No se pudo crear el tipo"),
        icon: "error",
      });
    }
  };

  const handleGuardar = async () => {
    if (saving || eliminando) return;

    const nombreLimpio = form.Nombre.trim();
    const cantidadNum = Number(form.Cantidad);
    const costoNum = form.Costo === "" ? 0 : Number(form.Costo);

    if (!form.IdTipo || !form.IdDepartamento || !nombreLimpio) {
      await mostrarSwal({
        title: "Faltan datos",
        text: "Tipo, departamento y nombre son obligatorios",
        icon: "warning",
      });
      return;
    }
    if (!Number.isInteger(cantidadNum) || cantidadNum < 1) {
      await mostrarSwal({
        title: "Cantidad inválida",
        text: "La cantidad debe ser un entero mayor o igual a 1",
        icon: "warning",
      });
      return;
    }
    if (!Number.isFinite(costoNum) || costoNum < 0) {
      await mostrarSwal({
        title: "Costo inválido",
        text: "El costo unitario debe ser un número mayor o igual a 0",
        icon: "warning",
      });
      return;
    }
    if (form.FechaInicio && form.FechaFin && form.FechaFin < form.FechaInicio) {
      await mostrarSwal({
        title: "Fechas inválidas",
        text: "La fecha fin no puede ser menor a la fecha inicio",
        icon: "warning",
      });
      return;
    }

    const opcional = (campo, valor) => {
      const limpio = typeof valor === "string" ? valor.trim() : valor;
      if (limpio) return limpio;
      if (editando && editando[campo]) return null;
      return undefined;
    };

    const payload = {
      IdTipo: Number(form.IdTipo),
      IdDepartamento: Number(form.IdDepartamento),
      Nombre: nombreLimpio,
      Referencia: opcional("Referencia", form.Referencia),
      Proveedor: opcional("Proveedor", form.Proveedor),
      Cantidad: cantidadNum,
      Costo: costoNum,
      FechaInicio: opcional("FechaInicio", form.FechaInicio),
      FechaFin: opcional("FechaFin", form.FechaFin),
      Observaciones: opcional("Observaciones", form.Observaciones),
    };

    setSaving(true);
    try {
      if (editando) {
        await api.patch(`/licencias/${editando.IdGasto}`, payload);
      } else {
        await api.post("/licencias", payload);
      }
      onOpenChange(false);
      Swal.fire(
        "Guardado",
        editando ? "Licencia actualizada" : "Licencia registrada",
        "success",
      );
      onGuardado();
    } catch (err) {
      await mostrarSwal({
        title: "Error",
        text: mensajeError(err, "No se pudo guardar"),
        icon: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open && !pausado} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle>
            {editando ? "Renovar / Editar licencia" : "Agregar licencia"}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Tipo</Label>
              <button
                type="button"
                onClick={crearNuevoTipo}
                className="text-xs font-medium text-sky-700 hover:underline"
              >
                + Nuevo tipo
              </button>
            </div>
            <select
              className={selectClass}
              value={form.IdTipo}
              onChange={(e) => set("IdTipo", e.target.value)}
            >
              <option value="">Selecciona...</option>
              {tipos.map((t) => (
                <option key={t.IdTipo} value={t.IdTipo}>
                  {t.Nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label>Departamento</Label>
            <select
              className={selectClass}
              value={form.IdDepartamento}
              onChange={(e) => set("IdDepartamento", e.target.value)}
            >
              <option value="">Selecciona...</option>
              {departamentos.map((d) => (
                <option key={d.Id_departamento} value={d.Id_departamento}>
                  {d.Nombre}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <Label>Nombre</Label>
          <Input
            maxLength={100}
            placeholder="Ej. Certificado SSL del portal interno"
            value={form.Nombre}
            onChange={(e) => set("Nombre", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label>Proveedor</Label>
            <Input
              maxLength={100}
              value={form.Proveedor}
              onChange={(e) => set("Proveedor", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Referencia (contrato / cuenta)</Label>
            <Input
              maxLength={100}
              value={form.Referencia}
              onChange={(e) => set("Referencia", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label>Cantidad</Label>
            <Input
              type="number"
              min="1"
              step="1"
              value={form.Cantidad}
              onChange={(e) => set("Cantidad", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Costo unitario</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={form.Costo}
              onChange={(e) => set("Costo", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Fecha inicio</Label>
            <Input
              type="date"
              value={form.FechaInicio}
              onChange={(e) => set("FechaInicio", e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Fecha fin</Label>
            <Input
              type="date"
              min={form.FechaInicio || undefined}
              value={form.FechaFin}
              onChange={(e) => set("FechaFin", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label>Observaciones</Label>
          <Input
            placeholder="Opcional"
            value={form.Observaciones}
            onChange={(e) => set("Observaciones", e.target.value)}
          />
        </div>

        <div className="flex justify-end text-sm">
          <span className="text-slate-500 mr-2">Importe total:</span>
          <strong className="tabular-nums text-slate-900">
            {moneda.format(
              Math.max(0, Number(form.Cantidad) || 0) *
                Math.max(0, Number(form.Costo) || 0),
            )}
          </strong>
        </div>

        <DialogFooter className="flex sm:justify-between gap-2">
          <div>
            {editando && (
              <Button
                type="button"
                variant="ghost"
                disabled={saving || eliminando}
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                onClick={() => onEliminar(editando)}
              >
                <Trash2 size={15} className="mr-1.5" /> Eliminar
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={saving || eliminando}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleGuardar}
              disabled={saving || eliminando}
              className="bg-sky-700 hover:bg-sky-800 text-white"
            >
              {saving
                ? "Guardando..."
                : editando
                  ? "Guardar cambios"
                  : "Registrar"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
