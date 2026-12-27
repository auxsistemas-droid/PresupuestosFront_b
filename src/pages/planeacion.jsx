import { useEffect, useState } from "react";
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
const BADGE = {
  pendiente:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  autorizado:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  rechazado: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400",
};
const fieldClass =
  "w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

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
const mensajeError = (err, fb) => {
  const m = err.response?.data?.message;
  return Array.isArray(m) ? m.join("\n") : m || fb;
};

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
  ) {
    return {
      error: `${pre}Revisa los renglones (descripción, cantidad >= 1 y costo válido)`,
    };
  }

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

// ============================================================================
// 1. COMPONENTE PRINCIPAL
// ============================================================================
export default function Planeacion() {
  const { user } = useAuth();
  const [planes, setPlanes] = useState([]);
  const [departamentos, setDepartamentos] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
    api.get("/departamento").then((r) => setDepartamentos(r.data));
    api.get("/periodos-fiscales").then((r) => setPeriodos(r.data));
  }, []);

  const abrirCrear = () => {
    setForm({
      idDepartamento: user?.Id_Departamento ?? "",
      idPeriodo: "",
      proyectos: [nuevoProyecto()],
    });
    setOpen(true);
  };

  const handleGuardar = () => {
    if (!form.idDepartamento || !form.idPeriodo) {
      return Swal.fire(
        "Faltan datos",
        "Departamento y periodo son obligatorios",
        "warning",
      );
    }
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
      <div className="p-8 max-w-7xl mx-auto min-h-screen bg-slate-50/50 dark:bg-slate-950">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Planeación de Presupuestos
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Crea y gestiona los proyectos de tu plan operativo por periodo
            </p>
          </div>
          <Button
            onClick={abrirCrear}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg rounded-xl px-5 py-6"
          >
            + Nuevo Plan Operativo
          </Button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {loading ? (
            <p className="p-8 text-center text-slate-500">Cargando...</p>
          ) : error ? (
            <p className="p-8 text-center text-rose-600">{error}</p>
          ) : !planes.length ? (
            <p className="p-8 text-center text-slate-500">
              Aún no hay planes operativos.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium">Departamento</th>
                    <th className="px-4 py-3 font-medium">Periodo</th>
                    <th className="px-4 py-3 font-medium">Solicitante</th>
                    <th className="px-4 py-3 font-medium">Proyectos</th>
                    <th className="px-4 py-3 font-medium">Avance</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {planes.map((p) => {
                    const avance = avancePlan(p.proyectos);
                    const n = p.proyectos?.length || 0;
                    return (
                      <tr
                        key={p.idPlan}
                        className="border-t border-slate-100 dark:border-slate-800"
                      >
                        <td className="px-4 py-3 font-medium">
                          {p.departamento?.Nombre}
                        </td>
                        <td className="px-4 py-3">{p.periodo?.Nombre}</td>
                        <td className="px-4 py-3">
                          {p.usuario?.Nombre} {p.usuario?.APaterno}{" "}
                          {p.usuario?.AMaterno}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium">
                            {n} {n === 1 ? "proyecto" : "proyectos"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className="h-2 rounded-full bg-emerald-500"
                                style={{ width: `${avance}%` }}
                              />
                            </div>
                            <span className="text-xs tabular-nums">
                              {avance}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {moneda.format(totalPlan(p.proyectos))}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${BADGE[p.autorizacion]}`}
                          >
                            {p.autorizacion}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPlanDetalle(p)}
                          >
                            Ver detalle
                          </Button>
                          {p.autorizacion === "pendiente" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:text-rose-700"
                              onClick={() => handleEliminar(p)}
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
        <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Nuevo plan operativo</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-2 border-b">
            <div className="space-y-1">
              <Label>Departamento</Label>
              <select
                className={`${fieldClass} h-10 disabled:opacity-70`}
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
            <div className="space-y-1">
              <Label>Periodo</Label>
              <select
                className={`${fieldClass} h-10`}
                value={form.idPeriodo}
                onChange={(e) =>
                  setForm({ ...form, idPeriodo: e.target.value })
                }
              >
                <option value="">Selecciona...</option>
                {periodos.map((p) => (
                  <option key={p.Id_Periodos} value={p.Id_Periodos}>
                    {p.Nombre} {p.Tipo ? `(${p.Tipo})` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-5">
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
                          proyectos: f.proyectos.filter((_, idx) => idx !== i),
                        }))
                    : null
                }
              />
            ))}
          </div>

          <div className="flex justify-between items-center pt-3 border-t">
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
            >
              + Agregar otro proyecto
            </Button>
            <div className="text-base">
              <span className="text-slate-500 mr-2">Total General:</span>
              <span className="font-extrabold tabular-nums text-emerald-700">
                {moneda.format(totalPlan(form.proyectos))}
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleGuardar}
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {saving ? "Guardando..." : "Guardar Plan"}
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
// 2. MODAL DE DETALLE (Ver proyectos + Agregar/Quitar proyectos)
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

  return (
    <Dialog
      open={!!plan}
      onOpenChange={(o) => !o && (setAgregando(false), onClose())}
    >
      <DialogContent className="sm:max-w-5xl max-h-[88vh] overflow-y-auto bg-white dark:bg-slate-900">
        {plan && (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
                <div>
                  <DialogTitle className="text-xl">
                    Plan Operativo — {plan.departamento?.Nombre}
                  </DialogTitle>
                  <p className="text-xs text-slate-500 mt-1">
                    Periodo: {plan.periodo?.Nombre} • {plan.usuario?.Nombre}{" "}
                    {plan.usuario?.APaterno}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${BADGE[plan.autorizacion]}`}
                  >
                    {plan.autorizacion}
                  </span>
                  {plan.autorizacion === "pendiente" && !agregando && (
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => {
                        setProyNuevo(nuevoProyecto());
                        setAgregando(true);
                      }}
                    >
                      + Agregar Proyecto
                    </Button>
                  )}
                </div>
              </div>
            </DialogHeader>

            {agregando && (
              <div className="space-y-3 border-b pb-4">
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
                  >
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={guardarNuevo}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {saving ? "Guardando..." : "Guardar Proyecto"}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-4 pt-1">
              {plan.proyectos?.map((proy, i) => (
                <div
                  key={proy.idProyecto}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-800/20"
                >
                  <div className="flex flex-wrap justify-between items-start gap-2 border-b pb-2">
                    <div>
                      <span className="text-xs font-semibold text-emerald-600">
                        Proyecto #{i + 1}
                      </span>
                      <h4 className="font-bold">{proy.proyecto}</h4>
                      <p className="text-xs text-slate-500">
                        {fmtFecha(proy.fechaInicio)} – {fmtFecha(proy.fechaFin)}{" "}
                        • Avance: {proy.porcentajeAvance}%
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-sm tabular-nums">
                        {moneda.format(totalDetalles(proy.detalles))}
                      </span>
                      {plan.autorizacion === "pendiente" &&
                        plan.proyectos.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600"
                            onClick={() => quitarProyecto(proy)}
                          >
                            Quitar
                          </Button>
                        )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Meta</dt>
                      <dd>{proy.meta || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Línea</dt>
                      <dd>{proy.linea || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Objetivo</dt>
                      <dd>{proy.objetivo || "—"}</dd>
                    </div>
                  </dl>

                  {proy.observaciones && (
                    <p className="text-xs text-slate-500">
                      <strong>Observaciones:</strong> {proy.observaciones}
                    </p>
                  )}

                  <div className="overflow-x-auto border rounded-lg bg-white dark:bg-slate-900">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-left">
                        <tr>
                          <th className="py-2 px-3">Descripción</th>
                          <th className="py-2 px-3 text-right">Cant.</th>
                          <th className="py-2 px-3 text-right">Costo</th>
                          <th className="py-2 px-3 text-right">Importe</th>
                          <th className="py-2 px-3">Mes</th>
                          <th className="py-2 px-3">Proveedor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {proy.detalles?.map((d) => (
                          <tr key={d.idDetalle}>
                            <td className="py-2 px-3">{d.descripcion}</td>
                            <td className="py-2 px-3 text-right">
                              {d.cantidad}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
                              {moneda.format(d.costo)}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">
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

            <div className="flex justify-end items-center pt-3 border-t text-base">
              <span className="text-slate-500 mr-2">Total del Plan:</span>
              <span className="font-extrabold tabular-nums text-emerald-700">
                {moneda.format(totalPlan(plan.proyectos))}
              </span>
            </div>

            <DialogFooter>
              <Button variant="outline" size="sm" onClick={onClose}>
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
// 3. FORMULARIO REUTILIZABLE DE PROYECTO + RENGLONES
// ============================================================================
function FormularioProyecto({ titulo, proy, onChange, onEliminar }) {
  const set = (campo, val) => onChange({ ...proy, [campo]: val });
  const setDet = (i, campo, val) =>
    set(
      "detalles",
      proy.detalles.map((d, idx) => (idx === i ? { ...d, [campo]: val } : d)),
    );

  return (
    <div className="rounded-2xl border-2 border-slate-200 bg-slate-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between border-b pb-2">
        <span className="font-bold text-emerald-700 text-sm">
          {titulo}
          {proy.proyecto ? `: ${proy.proyecto}` : ""}
        </span>
        {onEliminar && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-rose-600 h-7"
            onClick={onEliminar}
          >
            Quitar proyecto
          </Button>
        )}
      </div>

      <Input
        className="bg-white"
        placeholder="Nombre del proyecto / acción"
        maxLength={100}
        value={proy.proyecto}
        onChange={(e) => set("proyecto", e.target.value)}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          ["meta", "Meta"],
          ["linea", "Línea estratégica"],
          ["objetivo", "Objetivo"],
        ].map(([k, lbl]) => (
          <div key={k} className="space-y-1">
            <Label className="text-xs">{lbl}</Label>
            <textarea
              className={`${fieldClass} py-1.5 min-h-[60px]`}
              value={proy[k]}
              onChange={(e) => set(k, e.target.value)}
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div>
          <Label className="text-xs">Avance (%)</Label>
          <Input
            className="bg-white"
            type="number"
            min="0"
            max="100"
            value={proy.porcentajeAvance}
            onChange={(e) => set("porcentajeAvance", e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Fecha inicio</Label>
          <Input
            className="bg-white"
            type="date"
            value={proy.fechaInicio}
            onChange={(e) => set("fechaInicio", e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Fecha fin</Label>
          <Input
            className="bg-white"
            type="date"
            min={proy.fechaInicio || undefined}
            value={proy.fechaFin}
            onChange={(e) => set("fechaFin", e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Observaciones</Label>
          <Input
            className="bg-white"
            placeholder="Opcional"
            value={proy.observaciones}
            onChange={(e) => set("observaciones", e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <Label className="text-xs uppercase text-slate-500">
            Recursos requeridos
          </Label>
          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-xs"
            onClick={() => set("detalles", [...proy.detalles, nuevoDetalle()])}
          >
            + Renglón
          </Button>
        </div>

        {proy.detalles.map((d, i) => (
          <div key={i} className="rounded-xl border bg-white p-2.5 space-y-2">
            <div className="flex gap-2">
              <Input
                placeholder="Descripción del recurso"
                value={d.descripcion}
                onChange={(e) => setDet(i, "descripcion", e.target.value)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-rose-500 shrink-0"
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
                <Label className="text-[11px] text-slate-500">Cantidad</Label>
                <Input
                  type="number"
                  min="1"
                  value={d.cantidad}
                  onChange={(e) => setDet(i, "cantidad", e.target.value)}
                />
              </div>
              <div>
                <Label className="text-[11px] text-slate-500">Costo</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={d.costo}
                  onChange={(e) => setDet(i, "costo", e.target.value)}
                />
              </div>
              <div>
                <Label className="text-[11px] text-slate-500">Mes</Label>
                <Input
                  type="month"
                  value={d.mesRequerido}
                  onChange={(e) => setDet(i, "mesRequerido", e.target.value)}
                />
              </div>
              <div>
                <Label className="text-[11px] text-slate-500">Proveedor</Label>
                <Input
                  maxLength={100}
                  value={d.proveedor}
                  onChange={(e) => setDet(i, "proveedor", e.target.value)}
                />
              </div>
              <div className="text-right text-sm font-medium tabular-nums pb-2">
                {moneda.format(Number(d.cantidad || 0) * Number(d.costo || 0))}
              </div>
            </div>
          </div>
        ))}

        <div className="text-right text-xs">
          <span className="text-slate-500 mr-1">Subtotal:</span>
          <strong className="tabular-nums">
            {moneda.format(totalDetalles(proy.detalles))}
          </strong>
        </div>
      </div>
    </div>
  );
}
