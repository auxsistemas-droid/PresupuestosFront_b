import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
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
});

const ESTADOS = {
  pendiente: {
    badge:
      "bg-amber-100/80 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-500",
  },
  autorizado: {
    badge:
      "bg-emerald-100/80 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    dot: "bg-emerald-500",
  },
  rechazado: {
    badge:
      "bg-rose-100/80 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dot: "bg-rose-500",
  },
};

const FILTROS = [
  ["todos", "Todos"],
  ["pendiente", "Pendientes"],
  ["autorizado", "Autorizados"],
  ["rechazado", "Rechazados"],
];

const fieldCls =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500";
const btnPrimary =
  "bg-emerald-600 hover:bg-emerald-700 text-white rounded-full";

// ---- Fábricas y helpers ----
const nuevoDetalle = () => ({
  descripcion: "",
  cantidad: 1,
  costo: "",
  mesRequerido: "",
  proveedor: "",
});
const nuevoProyecto = () => ({
  proyecto: "",
  meta: "",
  linea: "",
  objetivo: "",
  porcentajeAvance: 0,
  fechaInicio: "",
  fechaFin: "",
  observaciones: "",
  detalles: [nuevoDetalle()],
});

const fmtFecha = (s) => (s ? s.split("-").reverse().join("/") : "—");
const fmtMes = (s) =>
  s
    ? new Date(`${s}T00:00:00`).toLocaleDateString("es-MX", {
        month: "long",
        year: "numeric",
      })
    : "—";
const nombreDe = (u) =>
  [u?.Nombre, u?.APaterno, u?.AMaterno].filter(Boolean).join(" ") || "—";
const mensajeError = (err, fb) =>
  Array.isArray(err.response?.data?.message)
    ? err.response.data.message.join("\n")
    : err.response?.data?.message || fb;

const totalDetalles = (det = []) =>
  det.reduce(
    (a, d) =>
      a +
      Number(d.importeTotal ?? Number(d.cantidad || 0) * Number(d.costo || 0)),
    0,
  );
const totalPlan = (proys = []) =>
  proys.reduce((a, p) => a + totalDetalles(p.detalles), 0);
const avancePlan = (proys = []) =>
  proys.length
    ? Math.round(
        proys.reduce((a, p) => a + Number(p.porcentajeAvance || 0), 0) /
          proys.length,
      )
    : 0;

const validarProyecto = (p, etiqueta = "") => {
  const pre = etiqueta ? `${etiqueta}: ` : "";
  if (!p.proyecto.trim())
    return { error: `${pre}El nombre del proyecto es obligatorio` };

  const avance = Number(p.porcentajeAvance);
  if (!Number.isInteger(avance) || avance < 0 || avance > 100)
    return { error: `${pre}El avance debe ser entero entre 0 y 100` };
  if (p.fechaInicio && p.fechaFin && p.fechaFin < p.fechaInicio)
    return { error: `${pre}La fecha fin es menor a la fecha inicio` };

  const detalles = p.detalles.map((d) => ({
    descripcion: d.descripcion.trim(),
    cantidad: Number(d.cantidad),
    costo: Number(d.costo),
    mesRequerido: d.mesRequerido ? `${d.mesRequerido}-01` : undefined,
    proveedor: d.proveedor.trim() || undefined,
  }));

  if (
    detalles.some(
      (d) =>
        !d.descripcion ||
        !Number.isInteger(d.cantidad) ||
        d.cantidad < 1 ||
        Number.isNaN(d.costo) ||
        d.costo < 0,
    )
  )
    return {
      error: `${pre}Revisa los renglones (descripción, cantidad >= 1 y costo válido)`,
    };

  return {
    data: {
      proyecto: p.proyecto.trim(),
      meta: p.meta.trim() || undefined,
      linea: p.linea.trim() || undefined,
      objetivo: p.objetivo.trim() || undefined,
      porcentajeAvance: avance,
      fechaInicio: p.fechaInicio || undefined,
      fechaFin: p.fechaFin || undefined,
      observaciones: p.observaciones.trim() || undefined,
      detalles,
    },
  };
};

const EstadoBadge = ({ estado }) => {
  const s = ESTADOS[estado] || {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold capitalize ${s.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {estado}
    </span>
  );
};

const BarraAvance = ({ valor = 0, ancho = "w-20" }) => {
  const pct = Math.min(100, Math.max(0, Number(valor) || 0));
  return (
    <div className="flex items-center gap-2">
      <div
        className={`h-2 ${ancho} rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden`}
      >
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
        {pct}%
      </span>
    </div>
  );
};

// ============================================================================
// 1. COMPONENTE PRINCIPAL
// ============================================================================
export default function Planeacion() {
  const { user } = useAuth();
  const [planes, setPlanes] = useState([]);
  const [catalogos, setCatalogos] = useState({ deps: [], periodos: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planDetalle, setPlanDetalle] = useState(null);
  const [form, setForm] = useState({
    idDepartamento: "",
    idPeriodo: "",
    proyectos: [nuevoProyecto()],
  });

  const cargarPlanes = () => {
    setLoading(true);
    api
      .get("/plan-operativo")
      .then((res) => {
        setPlanes(res.data);
        setError(null);
      })
      .catch(
        (err) =>
          err.response?.status !== 401 &&
          setError(mensajeError(err, "No se pudo cargar")),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    cargarPlanes();
    Promise.all([api.get("/departamento"), api.get("/periodos-fiscales")]).then(
      ([d, p]) => setCatalogos({ deps: d.data, periodos: p.data }),
    );
  }, []);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return planes.filter((p) => {
      if (filtroEstado !== "todos" && p.autorizacion !== filtroEstado)
        return false;
      if (!q) return true;
      const proys = (p.proyectos || []).map((x) => x.proyecto).join(" ");
      return `${p.departamento?.Nombre} ${p.periodo?.Nombre} ${nombreDe(p.usuario)} ${proys}`
        .toLowerCase()
        .includes(q);
    });
  }, [planes, busqueda, filtroEstado]);

  const abrirCrear = () => {
    setForm({
      idDepartamento: user?.Id_Departamento ?? "",
      idPeriodo: "",
      proyectos: [nuevoProyecto()],
    });
    setOpen(true);
  };

  const handleGuardar = () => {
    if (!form.idDepartamento || !form.idPeriodo)
      return Swal.fire(
        "Faltan datos",
        "Departamento y periodo son obligatorios",
        "warning",
      );

    const proyectos = [];
    for (let i = 0; i < form.proyectos.length; i++) {
      const res = validarProyecto(form.proyectos[i], `Proyecto #${i + 1}`);
      if (res.error) return Swal.fire("Revisa los datos", res.error, "warning");
      proyectos.push(res.data);
    }

    setSaving(true);
    api
      .post("/plan-operativo", {
        idDepartamento: Number(form.idDepartamento),
        idPeriodo: Number(form.idPeriodo),
        proyectos,
      })
      .then(() => {
        setOpen(false);
        Swal.fire("Guardado", "Plan operativo creado", "success");
        cargarPlanes();
      })
      .catch((err) =>
        Swal.fire("Error", mensajeError(err, "No se pudo guardar"), "error"),
      )
      .finally(() => setSaving(false));
  };

  const handleEliminar = (p) => {
    Swal.fire({
      title: "¿Eliminar plan operativo?",
      text: `Se eliminará el plan de "${p.departamento?.Nombre}" con sus ${p.proyectos?.length || 0} proyectos.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#e11d48",
    }).then((r) => {
      if (!r.isConfirmed) return;
      api
        .delete(`/plan-operativo/${p.idPlan}`)
        .then(() => {
          Swal.fire("Eliminado", "Plan eliminado", "success");
          cargarPlanes();
        })
        .catch((err) =>
          Swal.fire("Error", mensajeError(err, "No se pudo eliminar"), "error"),
        );
    });
  };

  const sincronizarPlan = (actualizado) => {
    setPlanDetalle(actualizado);
    setPlanes((prev) =>
      prev.map((x) => (x.idPlan === actualizado.idPlan ? actualizado : x)),
    );
  };

  return (
    <>
      <div className="p-6 md:p-8 max-w-7xl mx-auto min-h-screen bg-slate-50/70 dark:bg-slate-950 space-y-6">
        {/* Encabezado */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Planeación de Presupuestos
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Crea y gestiona los proyectos de tu plan operativo por periodo.
            </p>
          </div>
          <Button
            onClick={abrirCrear}
            className={`${btnPrimary} font-semibold shadow-md shadow-emerald-600/20 px-6 h-11 gap-2 transition-transform hover:scale-[1.02] active:scale-[0.98]`}
          >
            <span className="text-lg leading-none">+</span> Nuevo plan operativo
          </Button>
        </div>

        {/* Tabla y filtros */}
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTROS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFiltroEstado(key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    filtroEstado === key
                      ? "bg-slate-900 text-white dark:bg-emerald-600 shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar departamento, proyecto..."
                className="pl-4 pr-8 h-9 rounded-full bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-sm"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-12 flex flex-col items-center gap-3 text-slate-500 text-sm">
              <div className="h-7 w-7 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
              Cargando planes operativos...
            </div>
          ) : error ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-rose-600 font-medium">{error}</p>
              <Button
                variant="outline"
                onClick={cargarPlanes}
                className="rounded-full px-5"
              >
                Reintentar
              </Button>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                {planes.length === 0
                  ? "Aún no hay planes operativos"
                  : "No hay coincidencias con esos filtros"}
              </p>
              {planes.length === 0 ? (
                <Button onClick={abrirCrear} className={`${btnPrimary} px-5`}>
                  Crear primer plan
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setBusqueda("");
                    setFiltroEstado("todos");
                  }}
                  className="rounded-full px-4"
                >
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 text-left text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Departamento</th>
                    <th className="px-5 py-3.5 font-semibold">Periodo</th>
                    <th className="px-5 py-3.5 font-semibold">Solicitante</th>
                    <th className="px-5 py-3.5 font-semibold">Avance</th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Total
                    </th>
                    <th className="px-5 py-3.5 font-semibold">Estado</th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtrados.map((p) => {
                    const n = p.proyectos?.length || 0;
                    return (
                      <tr
                        key={p.idPlan}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {p.departamento?.Nombre || "—"}
                          </div>
                          <div className="text-xs text-slate-400">
                            {n} {n === 1 ? "proyecto" : "proyectos"}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                          {p.periodo?.Nombre || "—"}
                        </td>
                        <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                          {nombreDe(p.usuario)}
                        </td>
                        <td className="px-5 py-3.5">
                          <BarraAvance valor={avancePlan(p.proyectos)} />
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums">
                          {moneda.format(totalPlan(p.proyectos))}
                        </td>
                        <td className="px-5 py-3.5">
                          <EstadoBadge estado={p.autorizacion} />
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPlanDetalle(p)}
                            className="rounded-full px-3.5 h-8 text-xs"
                          >
                            Ver detalle
                          </Button>
                          {p.autorizacion === "pendiente" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEliminar(p)}
                              className="rounded-full px-3.5 h-8 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            >
                              Eliminar
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal de creación */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900">
          <DialogHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <DialogTitle className="text-xl font-bold">
              Nuevo plan operativo
            </DialogTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Define el periodo y registra los proyectos con sus recursos
              presupuestados.
            </p>
          </DialogHeader>

          <div className="space-y-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 p-4 border border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Datos generales
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Departamento</Label>
                <select
                  className={`${fieldCls} h-10 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:opacity-80`}
                  value={form.idDepartamento}
                  disabled
                >
                  <option value="">Selecciona...</option>
                  {catalogos.deps.map((d) => (
                    <option key={d.Id_departamento} value={d.Id_departamento}>
                      {d.Nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>
                  Periodo <span className="text-rose-500">*</span>
                </Label>
                <select
                  className={`${fieldCls} h-10`}
                  value={form.idPeriodo}
                  onChange={(e) =>
                    setForm({ ...form, idPeriodo: e.target.value })
                  }
                >
                  <option value="">Selecciona un periodo...</option>
                  {catalogos.periodos.map((p) => (
                    <option key={p.Id_Periodos} value={p.Id_Periodos}>
                      {p.Nombre} {p.Tipo ? `(${p.Tipo})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Proyectos ({form.proyectos.length})
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    proyectos: [...f.proyectos, nuevoProyecto()],
                  }))
                }
                className="rounded-full px-4 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300"
              >
                + Agregar otro proyecto
              </Button>
            </div>

            <div className="space-y-4">
              {form.proyectos.map((proy, i) => (
                <FormularioProyecto
                  key={i}
                  titulo={`Proyecto #${i + 1}`}
                  proy={proy}
                  onChange={(upd) =>
                    setForm((f) => ({
                      ...f,
                      proyectos: f.proyectos.map((x, idx) =>
                        idx === i ? upd : x,
                      ),
                    }))
                  }
                  onEliminar={
                    form.proyectos.length > 1
                      ? () =>
                          setForm((f) => ({
                            ...f,
                            proyectos: f.proyectos.filter(
                              (_, idx) => idx !== i,
                            ),
                          }))
                      : null
                  }
                />
              ))}
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-4 py-3">
              <span className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                Total general del plan
              </span>
              <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {moneda.format(totalPlan(form.proyectos))}
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-full px-5"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleGuardar}
              disabled={saving}
              className={`${btnPrimary} px-6`}
            >
              {saving ? "Guardando..." : "Guardar plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ModalDetallePlan
        plan={planDetalle}
        onClose={() => setPlanDetalle(null)}
        onActualizado={sincronizarPlan}
      />
    </>
  );
}

// ============================================================================
// 2. MODAL DE DETALLE (Ver, agregar y quitar proyectos)
// ============================================================================
function ModalDetallePlan({ plan, onClose, onActualizado }) {
  const [agregando, setAgregando] = useState(false);
  const [saving, setSaving] = useState(false);
  const [proyNuevo, setProyNuevo] = useState(nuevoProyecto());

  const guardarNuevo = () => {
    const res = validarProyecto(proyNuevo);
    if (res.error) return Swal.fire("Revisa los datos", res.error, "warning");
    setSaving(true);
    api
      .post(`/plan-operativo/${plan.idPlan}/proyectos`, res.data)
      .then((r) => {
        setAgregando(false);
        onActualizado(r.data);
        Swal.fire("Agregado", "Proyecto añadido al plan", "success");
      })
      .catch((err) =>
        Swal.fire("Error", mensajeError(err, "No se pudo agregar"), "error"),
      )
      .finally(() => setSaving(false));
  };

  const quitarProyecto = (proy) => {
    Swal.fire({
      title: "¿Quitar proyecto?",
      text: `Se eliminará "${proy.proyecto}" del plan.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#e11d48",
    }).then((r) => {
      if (!r.isConfirmed) return;
      api
        .delete(`/plan-operativo/${plan.idPlan}/proyectos/${proy.idProyecto}`)
        .then((res) => {
          onActualizado(res.data);
          Swal.fire("Eliminado", "Proyecto retirado", "success");
        })
        .catch((err) =>
          Swal.fire("Error", mensajeError(err, "No se pudo eliminar"), "error"),
        );
    });
  };

  const meta = plan
    ? [
        ["Departamento", plan.departamento?.Nombre || "—"],
        ["Periodo", plan.periodo?.Nombre || "—"],
        ["Solicitante", nombreDe(plan.usuario)],
      ]
    : [];

  return (
    <Dialog
      open={!!plan}
      onOpenChange={(o) => !o && (setAgregando(false), onClose())}
    >
      <DialogContent className="sm:max-w-5xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900">
        {plan && (
          <>
            <DialogHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
                <DialogTitle className="text-xl font-bold">
                  Plan Operativo — {plan.departamento?.Nombre}
                </DialogTitle>
                <div className="flex items-center gap-2">
                  <EstadoBadge estado={plan.autorizacion} />
                  {plan.autorizacion === "pendiente" && !agregando && (
                    <Button
                      size="sm"
                      className={`${btnPrimary} px-4 h-8 text-xs`}
                      onClick={() => {
                        setProyNuevo(nuevoProyecto());
                        setAgregando(true);
                      }}
                    >
                      + Agregar proyecto
                    </Button>
                  )}
                </div>
              </div>
            </DialogHeader>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {meta.map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3"
                >
                  <p className="text-slate-400 font-medium">{label}</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                    {val}
                  </p>
                </div>
              ))}
            </div>

            {agregando && (
              <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <FormularioProyecto
                  titulo={`Nuevo Proyecto #${(plan.proyectos?.length || 0) + 1}`}
                  proy={proyNuevo}
                  onChange={setProyNuevo}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAgregando(false)}
                    className="rounded-full px-4"
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={guardarNuevo}
                    className={`${btnPrimary} px-5`}
                  >
                    {saving ? "Guardando..." : "Guardar proyecto"}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {plan.proyectos?.map((proy, i) => (
                <div
                  key={proy.idProyecto}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/20"
                >
                  <div className="flex flex-wrap justify-between items-start gap-3 pb-2.5 border-b border-slate-200/70 dark:border-slate-800">
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Proyecto #{i + 1}
                      </span>
                      <h4 className="font-bold text-slate-900 dark:text-white">
                        {proy.proyecto}
                      </h4>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>
                          {fmtFecha(proy.fechaInicio)} –{" "}
                          {fmtFecha(proy.fechaFin)}
                        </span>
                        <BarraAvance
                          valor={proy.porcentajeAvance}
                          ancho="w-16"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-xs tabular-nums">
                        {moneda.format(totalDetalles(proy.detalles))}
                      </span>
                      {plan.autorizacion === "pendiente" &&
                        plan.proyectos.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="rounded-full h-7 px-3 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            onClick={() => quitarProyecto(proy)}
                          >
                            Quitar
                          </Button>
                        )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    {[
                      ["Meta", proy.meta],
                      ["Línea estratégica", proy.linea],
                      ["Objetivo", proy.objetivo],
                    ].map(([lbl, val]) => (
                      <div
                        key={lbl}
                        className="rounded-xl bg-white dark:bg-slate-900/70 p-2.5 border border-slate-100 dark:border-slate-800"
                      >
                        <dt className="text-slate-400 font-medium">{lbl}</dt>
                        <dd className="text-slate-700 dark:text-slate-200 mt-0.5">
                          {val || "—"}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {proy.observaciones && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/60 px-3 py-2 rounded-xl">
                      <strong>Observaciones:</strong> {proy.observaciones}
                    </p>
                  )}

                  <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-left">
                        <tr>
                          <th className="py-2 px-3 font-semibold">
                            Descripción
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Cant.
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Costo
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            Importe
                          </th>
                          <th className="py-2 px-3 font-semibold">Mes</th>
                          <th className="py-2 px-3 font-semibold">Proveedor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {proy.detalles?.map((d) => (
                          <tr key={d.idDetalle}>
                            <td className="py-2 px-3 font-medium">
                              {d.descripcion}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {d.cantidad}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {moneda.format(d.costo)}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold tabular-nums">
                              {moneda.format(d.importeTotal)}
                            </td>
                            <td className="py-2 px-3 capitalize">
                              {fmtMes(d.mesRequerido)}
                            </td>
                            <td className="py-2 px-3">{d.proveedor || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-4 py-3">
              <span className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                Total del plan operativo
              </span>
              <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {moneda.format(totalPlan(plan.proyectos))}
              </span>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                size="sm"
                onClick={onClose}
                className="rounded-full px-5"
              >
                Cerrar
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// 3. FORMULARIO REUTILIZABLE DE PROYECTO (Colapsable)
// ============================================================================
function FormularioProyecto({ titulo, proy, onChange, onEliminar }) {
  const [abierto, setAbierto] = useState(true);
  const set = (campo, val) => onChange({ ...proy, [campo]: val });
  const setDet = (i, campo, val) =>
    set(
      "detalles",
      proy.detalles.map((d, idx) => (idx === i ? { ...d, [campo]: val } : d)),
    );
  const subtotal = totalDetalles(proy.detalles);

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          className="flex items-center gap-2 text-left font-bold text-sm text-emerald-700 dark:text-emerald-400"
        >
          <span className="text-xs text-slate-400">{abierto ? "▾" : "▸"}</span>
          <span>
            {titulo}
            {proy.proyecto ? `: ${proy.proyecto}` : ""}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {moneda.format(subtotal)}
          </span>
          {onEliminar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 h-7 px-3 text-xs"
              onClick={onEliminar}
            >
              Quitar
            </Button>
          )}
        </div>
      </div>

      {abierto && (
        <div className="p-4 space-y-4">
          <div className="space-y-1">
            <Label className="text-xs">
              Nombre del proyecto / acción{" "}
              <span className="text-rose-500">*</span>
            </Label>
            <Input
              className="rounded-xl bg-white dark:bg-slate-900"
              placeholder="Ej. Renovación de equipo de cómputo"
              maxLength={100}
              value={proy.proyecto}
              onChange={(e) => set("proyecto", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              ["meta", "Meta"],
              ["linea", "Línea estratégica"],
              ["objetivo", "Objetivo"],
            ].map(([k, lbl]) => (
              <div key={k} className="space-y-1">
                <Label className="text-xs">{lbl}</Label>
                <textarea
                  className={`${fieldCls} py-2 min-h-[64px] resize-y`}
                  value={proy[k]}
                  onChange={(e) => set(k, e.target.value)}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between">
                <Label className="text-xs">Avance (%)</Label>
                <span className="text-xs font-semibold text-emerald-600 tabular-nums">
                  {proy.porcentajeAvance || 0}%
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={proy.porcentajeAvance || 0}
                  onChange={(e) => set("porcentajeAvance", e.target.value)}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <Input
                  className="w-16 rounded-xl bg-white dark:bg-slate-900 text-center px-1.5"
                  type="number"
                  min="0"
                  max="100"
                  value={proy.porcentajeAvance}
                  onChange={(e) => set("porcentajeAvance", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fecha inicio</Label>
              <Input
                className="rounded-xl bg-white dark:bg-slate-900"
                type="date"
                value={proy.fechaInicio}
                onChange={(e) => set("fechaInicio", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fecha fin</Label>
              <Input
                className="rounded-xl bg-white dark:bg-slate-900"
                type="date"
                min={proy.fechaInicio || undefined}
                value={proy.fechaFin}
                onChange={(e) => set("fechaFin", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Observaciones</Label>
              <Input
                className="rounded-xl bg-white dark:bg-slate-900"
                placeholder="Opcional"
                value={proy.observaciones}
                onChange={(e) => set("observaciones", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recursos requeridos ({proy.detalles.length})
              </Label>
              <Button
                type="button"
                size="sm"
                className={`${btnPrimary} h-8 px-3.5 text-xs`}
                onClick={() =>
                  set("detalles", [...proy.detalles, nuevoDetalle()])
                }
              >
                + Agregar renglón
              </Button>
            </div>

            {proy.detalles.map((d, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 space-y-2.5"
              >
                <div className="flex gap-2">
                  <Input
                    className="rounded-xl"
                    placeholder="Descripción del recurso *"
                    value={d.descripcion}
                    onChange={(e) => setDet(i, "descripcion", e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Quitar renglón"
                    className="h-9 w-9 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
                    disabled={proy.detalles.length === 1}
                    onClick={() =>
                      set(
                        "detalles",
                        proy.detalles.filter((_, idx) => idx !== i),
                      )
                    }
                  >
                    ✕
                  </Button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                  <div>
                    <Label className="text-[11px] text-slate-500">
                      Cantidad
                    </Label>
                    <Input
                      className="rounded-xl"
                      type="number"
                      min="1"
                      step="1"
                      value={d.cantidad}
                      onChange={(e) => setDet(i, "cantidad", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-500">
                      Costo (MXN)
                    </Label>
                    <Input
                      className="rounded-xl"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={d.costo}
                      onChange={(e) => setDet(i, "costo", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-500">
                      Mes requerido
                    </Label>
                    <Input
                      className="rounded-xl"
                      type="month"
                      value={d.mesRequerido}
                      onChange={(e) =>
                        setDet(i, "mesRequerido", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] text-slate-500">
                      Proveedor
                    </Label>
                    <Input
                      className="rounded-xl"
                      maxLength={100}
                      placeholder="Opcional"
                      value={d.proveedor}
                      onChange={(e) => setDet(i, "proveedor", e.target.value)}
                    />
                  </div>
                  <div className="col-span-2 md:col-span-1 text-right text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums pb-2">
                    {moneda.format(
                      Number(d.cantidad || 0) * Number(d.costo || 0),
                    )}
                  </div>
                </div>
              </div>
            ))}

            <div className="flex justify-end items-center gap-2 pt-1 text-xs">
              <span className="text-slate-500">Subtotal del proyecto:</span>
              <span className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">
                {moneda.format(subtotal)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
