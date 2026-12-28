import { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import api from "../api/axios";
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
import { useAuth } from "@/context/AuthContext";

const moneda = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

const DETALLE_VACIO = { concepto: "", cantidad: 1, precioUnitario: "" };

const FORM_VACIO = {
  idDepartamento: "",
  idPeriodo: "",
  observaciones: "",
  detalles: [{ ...DETALLE_VACIO }],
};

const BADGE = {
  pendiente:
    "bg-amber-100/80 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  autorizado:
    "bg-emerald-100/80 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  rechazado:
    "bg-rose-100/80 text-rose-800 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
};

const BADGE_DOT = {
  pendiente: "bg-amber-500",
  autorizado: "bg-emerald-500",
  rechazado: "bg-rose-500",
};

const ESTADOS_FILTRO = [
  { key: "todos", label: "Todos" },
  { key: "pendiente", label: "Pendientes" },
  { key: "autorizado", label: "Autorizados" },
  { key: "rechazado", label: "Rechazados" },
];

const selectClass =
  "w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500";

const inputClass =
  "rounded-xl border-slate-200 dark:border-slate-700 focus-visible:ring-emerald-500/40 focus-visible:border-emerald-500";

const mensajeError = (err, fallback) => {
  const msg = err.response?.data?.message;
  return Array.isArray(msg) ? msg.join("\n") : msg || fallback;
};

const totalDe = (detalles = []) =>
  detalles.reduce((acc, d) => acc + Number(d.precioExtendido || 0), 0);

const nombreCompleto = (u) =>
  [u?.Nombre, u?.APaterno, u?.AMaterno].filter(Boolean).join(" ") || "—";

export default function Papeleria() {
  const { user } = useAuth();

  const [papelerias, setPapelerias] = useState([]);
  const [departamentos, setDepartamentos] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [materiales, setMateriales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filtros de vista
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos");

  // Modales y formulario
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(FORM_VACIO);
  const [papeleriaDetalle, setPapeleriaDetalle] = useState(null);
  const [artopen, setArtOpen] = useState(false);

  const cargarPapelerias = () => {
    setLoading(true);
    api
      .get("/papeleria")
      .then((res) => {
        setPapelerias(res.data);
        setError(null);
      })
      .catch((err) => {
        if (err.response?.status === 401) return;
        setError(mensajeError(err, "No se pudo cargar la papelería"));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    cargarPapelerias();
    api.get("/departamento").then((res) => setDepartamentos(res.data));
    api.get("/periodos-fiscales").then((res) => setPeriodos(res.data));
    api.get("/papeleria/materiales").then((res) => setMateriales(res.data));
  }, []);

  // Resumen superior
  const resumen = useMemo(() => {
    let pendientes = 0;
    let autorizadas = 0;
    let montoTotal = 0;

    for (const p of papelerias) {
      if (p.autorizacion === "pendiente") pendientes += 1;
      if (p.autorizacion === "autorizado") autorizadas += 1;
      montoTotal += totalDe(p.detalles);
    }

    return {
      total: papelerias.length,
      pendientes,
      autorizadas,
      montoTotal,
    };
  }, [papelerias]);

  // Listado filtrado
  const papeleriasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return papelerias.filter((p) => {
      if (filtroEstado !== "todos" && p.autorizacion !== filtroEstado) {
        return false;
      }
      if (!q) return true;
      const texto = [
        `#${p.idPapeleria}`,
        p.departamento?.Nombre,
        p.periodo?.Nombre,
        nombreCompleto(p.usuario),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return texto.includes(q);
    });
  }, [papelerias, busqueda, filtroEstado]);

  const handleAbrirCrear = () => {
    setForm({
      ...FORM_VACIO,
      idDepartamento: user?.Id_Departamento ?? "",
      detalles: [{ ...DETALLE_VACIO }],
    });
    setOpen(true);
  };

  // ---- Renglones del formulario ----
  const setDetalle = (i, campo, valor) =>
    setForm((f) => ({
      ...f,
      detalles: f.detalles.map((d, idx) =>
        idx === i ? { ...d, [campo]: valor } : d,
      ),
    }));

  const handleSelectMaterial = (i, conceptoSeleccionado) => {
    const material = materiales.find(
      (m) => m.concepto === conceptoSeleccionado,
    );

    setForm((f) => ({
      ...f,
      detalles: f.detalles.map((d, idx) =>
        idx === i
          ? {
              ...d,
              concepto: conceptoSeleccionado,
              precioUnitario:
                material && material.precioReferencia !== undefined
                  ? String(material.precioReferencia)
                  : d.precioUnitario,
            }
          : d,
      ),
    }));
  };

  const agregarDetalle = () =>
    setForm((f) => ({ ...f, detalles: [...f.detalles, { ...DETALLE_VACIO }] }));

  const quitarDetalle = (i) =>
    setForm((f) => ({
      ...f,
      detalles: f.detalles.filter((_, idx) => idx !== i),
    }));

  const totalForm = form.detalles.reduce(
    (acc, d) => acc + Number(d.cantidad || 0) * Number(d.precioUnitario || 0),
    0,
  );

  // ---- Guardar ----
  const handleGuardar = () => {
    if (!form.idDepartamento || !form.idPeriodo) {
      Swal.fire("Faltan datos", "Selecciona departamento y periodo", "warning");
      return;
    }
    const detalles = form.detalles.map((d) => ({
      concepto: d.concepto.trim(),
      cantidad: Number(d.cantidad),
      precioUnitario: Number(d.precioUnitario),
    }));
    if (
      detalles.some(
        (d) =>
          !d.concepto ||
          !Number.isInteger(d.cantidad) ||
          d.cantidad < 1 ||
          Number.isNaN(d.precioUnitario) ||
          d.precioUnitario < 0,
      )
    ) {
      Swal.fire(
        "Revisa los renglones",
        "Cada renglón necesita concepto, cantidad entera mayor a 0 y precio válido",
        "warning",
      );
      return;
    }

    setSaving(true);
    api
      .post("/papeleria", {
        idDepartamento: Number(form.idDepartamento),
        idPeriodo: Number(form.idPeriodo),
        observaciones: form.observaciones.trim() || undefined,
        detalles,
      })
      .then(() => {
        setOpen(false);
        Swal.fire("Guardado", "Solicitud de papelería creada", "success");
        cargarPapelerias();
      })
      .catch((err) =>
        Swal.fire("Error", mensajeError(err, "No se pudo guardar"), "error"),
      )
      .finally(() => setSaving(false));
  };

  // ---- Eliminar ----
  const handleEliminar = (p) => {
    Swal.fire({
      title: "¿Eliminar solicitud?",
      text: `Se eliminará la solicitud #${p.idPapeleria} con todos sus renglones.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#e11d48",
    }).then((result) => {
      if (!result.isConfirmed) return;
      api
        .delete(`/papeleria/${p.idPapeleria}`)
        .then(() => {
          Swal.fire("Eliminada", "La solicitud fue eliminada", "success");
          cargarPapelerias();
        })
        .catch((err) =>
          Swal.fire("Error", mensajeError(err, "No se pudo eliminar"), "error"),
        );
    });
  };

  const handleCrearMaterial = async (nuevoMaterial) => {
    const { data } = await api.post("/papeleria/materiales", nuevoMaterial);

    setMateriales((prev) =>
      [...prev, data].sort((a, b) => a.concepto.localeCompare(b.concepto)),
    );

    // Si hay un renglón sin concepto seleccionado, lo llena con el artículo recién creado
    setForm((f) => {
      const idxVacio = f.detalles.findIndex((d) => !d.concepto);
      if (idxVacio === -1) return f;
      return {
        ...f,
        detalles: f.detalles.map((d, i) =>
          i === idxVacio
            ? {
                ...d,
                concepto: data.concepto,
                precioUnitario: String(data.precioReferencia ?? 0),
              }
            : d,
        ),
      };
    });
  };

  return (
    <>
      <div className="p-6 md:p-8 max-w-7xl mx-auto min-h-screen bg-slate-50/70 dark:bg-slate-950 space-y-6">
        {/* Encabezado Principal */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Papelería
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Planea, consulta y administra las solicitudes de insumos de tu
              departamento.
            </p>
          </div>

          <Button
            onClick={handleAbrirCrear}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md shadow-emerald-600/20 rounded-full px-6 h-11 flex items-center gap-2 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nueva solicitud
          </Button>
        </div>

        {/* Barra de búsqueda y filtros */}
        <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filtros por estado */}
            <div className="flex flex-wrap items-center gap-1.5">
              {ESTADOS_FILTRO.map((estado) => {
                const activo = filtroEstado === estado.key;
                return (
                  <button
                    key={estado.key}
                    type="button"
                    onClick={() => setFiltroEstado(estado.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      activo
                        ? "bg-slate-900 text-white dark:bg-emerald-600 dark:text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {estado.label}
                  </button>
                );
              })}
            </div>

            {/* Buscador */}
            <div className="relative w-full lg:w-72">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar departamento, periodo..."
                className="pl-9 pr-8 h-9 rounded-full bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-sm focus-visible:ring-emerald-500/40"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs px-1"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Listado */}
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <div className="h-7 w-7 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
              <p className="text-sm">Cargando solicitudes...</p>
            </div>
          ) : error ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-rose-600 font-medium">{error}</p>
              <Button
                variant="outline"
                onClick={cargarPapelerias}
                className="rounded-full px-5"
              >
                Reintentar
              </Button>
            </div>
          ) : papelerias.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6M12 18v-6M9 15h6" />
                </svg>
              </div>
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Aún no hay solicitudes de papelería
                </p>
                <p className="text-sm text-slate-500 mt-0.5">
                  Crea tu primera solicitud para comenzar a planear tus
                  materiales.
                </p>
              </div>
              <Button
                onClick={handleAbrirCrear}
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-5"
              >
                Crear primera solicitud
              </Button>
            </div>
          ) : papeleriasFiltradas.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-slate-600 dark:text-slate-300 font-medium">
                No se encontraron solicitudes con esos filtros
              </p>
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
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-left text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Departamento</th>
                    <th className="px-5 py-3.5 font-semibold">Periodo</th>
                    <th className="px-5 py-3.5 font-semibold">Solicitante</th>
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
                  {papeleriasFiltradas.map((p) => (
                    <FilaPapeleria
                      key={p.idPapeleria}
                      p={p}
                      onVerDetalle={() => setPapeleriaDetalle(p)}
                      onEliminar={() => handleEliminar(p)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal de creación */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900">
          <DialogHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <DialogTitle className="text-xl font-bold">
              Nueva solicitud de papelería
            </DialogTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Selecciona el periodo y agrega los artículos necesarios. El total
              se calcula automáticamente.
            </p>
          </DialogHeader>

          {/* Paso 1: Datos generales */}
          <div className="space-y-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 p-4 border border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Datos generales
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Departamento</Label>
                <select
                  className={`${selectClass} disabled:bg-slate-100 dark:disabled:bg-slate-800/80 disabled:opacity-80 disabled:cursor-not-allowed`}
                  value={form.idDepartamento}
                  disabled
                >
                  <option value="">Selecciona...</option>
                  {departamentos.map((d) => (
                    <option key={d.Id_departamento} value={d.Id_departamento}>
                      {d.Nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>
                  Periodo <span className="text-rose-500">*</span>
                </Label>
                <select
                  className={selectClass}
                  value={form.idPeriodo}
                  onChange={(e) =>
                    setForm({ ...form, idPeriodo: e.target.value })
                  }
                >
                  <option value="">Selecciona un periodo...</option>
                  {periodos.map((p) => (
                    <option key={p.Id_Periodos} value={p.Id_Periodos}>
                      {p.Nombre} {p.Tipo ? `(${p.Tipo})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Observaciones</Label>
              <Input
                className={inputClass}
                value={form.observaciones}
                onChange={(e) =>
                  setForm({ ...form, observaciones: e.target.value })
                }
                placeholder="Ej. Material para cierre trimestral (opcional)"
              />
            </div>
          </div>

          {/* Paso 2: Materiales */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  2. Artículos solicitados ({form.detalles.length})
                </p>
                <button
                  type="button"
                  onClick={() => setArtOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25 transition-colors"
                >
                  + Nuevo en catálogo
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={agregarDetalle}
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-4 shadow-sm"
              >
                + Agregar renglón
              </Button>
            </div>

            <div className="hidden md:grid grid-cols-12 gap-2 text-xs font-medium text-slate-500 px-3">
              <span className="col-span-5">Concepto</span>
              <span className="col-span-2">Cantidad</span>
              <span className="col-span-2">Precio unit.</span>
              <span className="col-span-2 text-right">Importe</span>
              <span className="col-span-1" />
            </div>

            <div className="space-y-2.5">
              {form.detalles.map((d, i) => {
                const importe =
                  Number(d.cantidad || 0) * Number(d.precioUnitario || 0);
                return (
                  <div
                    key={i}
                    className="grid grid-cols-12 gap-2.5 items-center p-3 md:p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60"
                  >
                    <div className="col-span-12 md:col-span-5 space-y-1">
                      <span className="md:hidden text-[11px] font-medium text-slate-500">
                        Concepto
                      </span>
                      <select
                        className={selectClass}
                        value={d.concepto}
                        onChange={(e) =>
                          handleSelectMaterial(i, e.target.value)
                        }
                      >
                        <option value="">Selecciona un artículo...</option>
                        {materiales.map((m) => (
                          <option key={m.idMaterial} value={m.concepto}>
                            {m.concepto}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-5 md:col-span-2 space-y-1">
                      <span className="md:hidden text-[11px] font-medium text-slate-500">
                        Cantidad
                      </span>
                      <Input
                        className={inputClass}
                        type="number"
                        min="1"
                        step="1"
                        value={d.cantidad}
                        onChange={(e) =>
                          setDetalle(i, "cantidad", e.target.value)
                        }
                      />
                    </div>

                    <div className="col-span-7 md:col-span-2 space-y-1">
                      <span className="md:hidden text-[11px] font-medium text-slate-500">
                        Precio unit.
                      </span>
                      <Input
                        className={inputClass}
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={d.precioUnitario}
                        onChange={(e) =>
                          setDetalle(i, "precioUnitario", e.target.value)
                        }
                      />
                    </div>

                    <div className="col-span-9 md:col-span-2 text-left md:text-right text-sm font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                      <span className="md:hidden text-xs font-normal text-slate-500 mr-1.5">
                        Importe:
                      </span>
                      {moneda.format(importe)}
                    </div>

                    <div className="col-span-3 md:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Quitar renglón"
                        className="h-8 w-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        disabled={form.detalles.length === 1}
                        onClick={() => quitarDetalle(i)}
                      >
                        ✕
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Total del formulario */}
            <div className="flex items-center justify-between rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-4 py-3">
              <span className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
                Total estimado de la solicitud
              </span>
              <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {moneda.format(totalForm)}
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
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
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-6 shadow-sm"
            >
              {saving ? "Guardando..." : "Guardar solicitud"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de detalle */}
      <ModalDetallePapeleria
        papeleria={papeleriaDetalle}
        onClose={() => setPapeleriaDetalle(null)}
      />

      {/* Modal de nuevo artículo de catálogo */}
      <ModalAgregarArticulo
        artopen={artopen}
        setArtOpen={setArtOpen}
        onSave={handleCrearMaterial}
      />
    </>
  );
}

function ResumenCard({
  titulo,
  valor,
  subtitulo,
  acento = "",
  tabular = false,
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {titulo}
      </p>
      <p
        className={`text-2xl font-extrabold mt-1 text-slate-900 dark:text-white ${acento} ${
          tabular ? "tabular-nums" : ""
        }`}
      >
        {valor}
      </p>
      <p className="text-[11px] text-slate-400 mt-0.5">{subtitulo}</p>
    </div>
  );
}

// Fila de la tabla
function FilaPapeleria({ p, onVerDetalle, onEliminar }) {
  const numArticulos = p.detalles?.length || 0;

  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
      <td className="px-5 py-3.5">
        <div className="font-semibold text-slate-900 dark:text-slate-100">
          {p.departamento?.Nombre || "—"}
        </div>
        <div className="text-xs text-slate-400">
          Solicitud #{p.idPapeleria} • {numArticulos}{" "}
          {numArticulos === 1 ? "artículo" : "artículos"}
        </div>
      </td>
      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
        {p.periodo?.Nombre || "—"}
      </td>
      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
        {nombreCompleto(p.usuario)}
      </td>
      <td className="px-5 py-3.5 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
        {moneda.format(totalDe(p.detalles))}
      </td>
      <td className="px-5 py-3.5">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold capitalize ${
            BADGE[p.autorizacion] || "bg-slate-100 text-slate-600"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              BADGE_DOT[p.autorizacion] || "bg-slate-400"
            }`}
          />
          {p.autorizacion}
        </span>
      </td>
      <td className="px-5 py-3.5 text-right whitespace-nowrap">
        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onVerDetalle}
            className="rounded-full px-3.5 h-8 text-xs font-medium"
          >
            Ver detalle
          </Button>
          {p.autorizacion === "pendiente" && (
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full px-3.5 h-8 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              onClick={onEliminar}
            >
              Eliminar
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}

function ModalDetallePapeleria({ papeleria, onClose }) {
  return (
    <Dialog open={!!papeleria} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900">
        {papeleria && (
          <>
            <DialogHeader className="pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3 pr-6">
                <div>
                  <DialogTitle className="text-xl font-bold">
                    Solicitud #{papeleria.idPapeleria}
                  </DialogTitle>
                  <p className="text-xs text-slate-500 mt-1">
                    Detalle completo de materiales solicitados
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                    BADGE[papeleria.autorizacion] ||
                    "bg-slate-100 text-slate-600"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      BADGE_DOT[papeleria.autorizacion] || "bg-slate-400"
                    }`}
                  />
                  {papeleria.autorizacion}
                </span>
              </div>
            </DialogHeader>

            {/* Metadatos */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <p className="text-slate-400 font-medium">Departamento</p>
                <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {papeleria.departamento?.Nombre || "—"}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <p className="text-slate-400 font-medium">Periodo</p>
                <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {papeleria.periodo?.Nombre || "—"}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <p className="text-slate-400 font-medium">Solicitante</p>
                <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                  {nombreCompleto(papeleria.usuario)}
                </p>
              </div>
            </div>

            {papeleria.observaciones && (
              <div className="text-sm text-slate-600 dark:text-slate-300 bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 p-3.5 rounded-xl">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Observaciones:
                </span>{" "}
                {papeleria.observaciones}
              </div>
            )}

            {/* Tabla de artículos */}
            <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-left">
                  <tr>
                    <th className="py-2.5 px-3.5 font-semibold">Concepto</th>
                    <th className="py-2.5 px-3.5 font-semibold text-right">
                      Cantidad
                    </th>
                    <th className="py-2.5 px-3.5 font-semibold text-right">
                      Precio unit.
                    </th>
                    <th className="py-2.5 px-3.5 font-semibold text-right">
                      Importe
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {papeleria.detalles?.map((d) => (
                    <tr key={d.idDetalle}>
                      <td className="py-2.5 px-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {d.concepto}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums">
                        {d.cantidad}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums">
                        {moneda.format(d.precioUnitario)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums">
                        {moneda.format(d.precioExtendido)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 text-sm">
                <span className="text-slate-500 font-medium">
                  Total de la solicitud
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {moneda.format(totalDe(papeleria.detalles))}
                </span>
              </div>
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

function ModalAgregarArticulo({ artopen, setArtOpen, onSave }) {
  const INICIAL = { concepto: "", precioReferencia: "" };
  const [form, setForm] = useState(INICIAL);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const handleOpenChange = (isOpen) => {
    setArtOpen(isOpen);
    if (!isOpen) {
      setForm(INICIAL);
      setError(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const concepto = form.concepto.trim();
    const precio = Number(form.precioReferencia);

    if (!concepto) return setError("El concepto es obligatorio");
    if (form.precioReferencia === "" || Number.isNaN(precio) || precio < 0)
      return setError("Captura un precio de referencia válido");

    try {
      setSaving(true);
      setError(null);
      await onSave({ concepto, precioReferencia: precio });
      handleOpenChange(false);
    } catch (err) {
      setError(mensajeError(err, "No se pudo guardar el artículo"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={artopen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl bg-white dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Nuevo artículo de papelería
          </DialogTitle>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Se guardará en el catálogo y se asignará automáticamente al primer
            renglón vacío.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="concepto-articulo">
              Concepto <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="concepto-articulo"
              className={inputClass}
              maxLength={150}
              placeholder="Ej. Paquete de 500 hojas tamaño carta"
              value={form.concepto}
              onChange={(e) => setForm({ ...form, concepto: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="precio-articulo">
              Precio de referencia (MXN){" "}
              <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="precio-articulo"
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={form.precioReferencia}
              onChange={(e) =>
                setForm({ ...form, precioReferencia: e.target.value })
              }
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 rounded-xl">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="rounded-full px-5"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-5"
            >
              {saving ? "Guardando..." : "Guardar artículo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
