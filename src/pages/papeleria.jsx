import { useEffect, useState } from "react";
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
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  autorizado:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  rechazado: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400",
};

const selectClass =
  "w-full h-10 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";

const mensajeError = (err, fallback) => {
  const msg = err.response?.data?.message;
  return Array.isArray(msg) ? msg.join("\n") : msg || fallback;
};

const totalDe = (detalles = []) =>
  detalles.reduce((acc, d) => acc + Number(d.precioExtendido || 0), 0);

export default function Papeleria() {
  const { user } = useAuth();

  const [papelerias, setPapelerias] = useState([]);
  const [departamentos, setDepartamentos] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [materiales, setMateriales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
      <div className="p-8 max-w-7xl mx-auto min-h-screen bg-slate-50/50 dark:bg-slate-950">
        {/* Encabezado Principal */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Papelería
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Planea tus recursos de papelería
            </p>
          </div>

          <Button
            onClick={handleAbrirCrear}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/20 rounded-xl px-5 py-6 flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Nuevo Material de Papelería
          </Button>
        </div>

        {/* Listado */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {loading ? (
            <p className="p-8 text-center text-slate-500">Cargando...</p>
          ) : error ? (
            <p className="p-8 text-center text-rose-600">{error}</p>
          ) : papelerias.length === 0 ? (
            <p className="p-8 text-center text-slate-500">
              Aún no hay solicitudes de papelería.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium">Departamento</th>
                    <th className="px-4 py-3 font-medium">Periodo</th>
                    <th className="px-4 py-3 font-medium">Solicitante</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {papelerias.map((p) => (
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
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle>Nueva solicitud de papelería</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Departamento</Label>
              <select
                className={`${selectClass} disabled:opacity-70 disabled:cursor-not-allowed`}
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

            <div className="space-y-2">
              <Label>Periodo</Label>
              <select
                className={selectClass}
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

          <div className="space-y-2">
            <Label>Observaciones</Label>
            <Input
              value={form.observaciones}
              onChange={(e) =>
                setForm({ ...form, observaciones: e.target.value })
              }
              placeholder="Opcional"
            />
          </div>

          {/* Renglones */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <Label className="text-base">Materiales</Label>
                <button
                  type="button"
                  onClick={() => setArtOpen(true)}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline dark:text-emerald-400"
                >
                  + Nuevo material en catálogo
                </button>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={agregarDetalle}
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
              >
                + Agregar Artículo
              </Button>
            </div>

            <div className="hidden md:grid grid-cols-12 gap-2 text-xs text-slate-500 px-1">
              <span className="col-span-6">Concepto</span>
              <span className="col-span-2">Cantidad</span>
              <span className="col-span-2">Precio unit.</span>
              <span className="col-span-2 text-right">Importe</span>
            </div>

            {form.detalles.map((d, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <select
                  className={`${selectClass} col-span-12 md:col-span-6`}
                  value={d.concepto}
                  onChange={(e) => handleSelectMaterial(i, e.target.value)}
                >
                  <option value="">Selecciona un artículo...</option>
                  {materiales.map((m) => (
                    <option key={m.idMaterial} value={m.concepto}>
                      {m.concepto}
                    </option>
                  ))}
                </select>
                <Input
                  className="col-span-4 md:col-span-2"
                  type="number"
                  min="1"
                  step="1"
                  value={d.cantidad}
                  onChange={(e) => setDetalle(i, "cantidad", e.target.value)}
                />
                <Input
                  className="col-span-4 md:col-span-2"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={d.precioUnitario}
                  onChange={(e) =>
                    setDetalle(i, "precioUnitario", e.target.value)
                  }
                />
                <div className="col-span-3 md:col-span-1 text-right text-sm tabular-nums">
                  {moneda.format(
                    Number(d.cantidad || 0) * Number(d.precioUnitario || 0),
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="col-span-1 text-rose-500 hover:text-rose-600"
                  disabled={form.detalles.length === 1}
                  onClick={() => quitarDetalle(i)}
                >
                  ✕
                </Button>
              </div>
            ))}

            <div className="flex justify-end pt-2 text-sm">
              <span className="text-slate-500 mr-2">Total:</span>
              <span className="font-bold tabular-nums">
                {moneda.format(totalForm)}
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
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de detalle */}
      <ModalDetallePapeleria
        papeleria={papeleriaDetalle}
        onClose={() => setPapeleriaDetalle(null)}
      />
      <ModalAgregarArticulo
        artopen={artopen}
        setArtOpen={setArtOpen}
        onSave={handleCrearMaterial}
      />
    </>
  );
}

// 1️⃣ Fila de la tabla
function FilaPapeleria({ p, onVerDetalle, onEliminar }) {
  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className="px-4 py-3">{p.departamento?.Nombre}</td>
      <td className="px-4 py-3">{p.periodo?.Nombre}</td>
      <td className="px-4 py-3">
        {p.usuario?.Nombre} {p.usuario?.APaterno} {p.usuario?.AMaterno}
      </td>
      <td className="px-4 py-3 text-right font-medium tabular-nums">
        {moneda.format(totalDe(p.detalles))}
      </td>
      <td className="px-4 py-3">
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${BADGE[p.autorizacion]}`}
        >
          {p.autorizacion}
        </span>
      </td>
      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
        <Button variant="ghost" size="sm" onClick={onVerDetalle}>
          Ver detalle
        </Button>
        {p.autorizacion === "pendiente" && (
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:text-rose-700"
            onClick={onEliminar}
          >
            Eliminar
          </Button>
        )}
      </td>
    </tr>
  );
}

function ModalDetallePapeleria({ papeleria, onClose }) {
  return (
    <Dialog open={!!papeleria} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto bg-white dark:bg-slate-900">
        {papeleria && (
          <>
            <DialogHeader>
              <div className="flex items-center justify-between pr-6">
                <div>
                  <DialogTitle>
                    Solicitud de Papelería #{papeleria.idPapeleria}
                  </DialogTitle>
                  <p className="text-xs text-slate-500 mt-1">
                    {papeleria.departamento?.Nombre} •{" "}
                    {papeleria.periodo?.Nombre}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${BADGE[papeleria.autorizacion]}`}
                >
                  {papeleria.autorizacion}
                </span>
              </div>
            </DialogHeader>

            <div className="text-xs text-slate-500">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Solicitante:
              </span>{" "}
              {papeleria.usuario?.Nombre} {papeleria.usuario?.APaterno}{" "}
              {papeleria.usuario?.AMaterno}
            </div>

            {papeleria.observaciones && (
              <p className="text-sm text-slate-500 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
                <span className="font-medium">Observaciones:</span>{" "}
                {papeleria.observaciones}
              </p>
            )}

            {/* Tabla de artículos */}
            <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-left">
                  <tr>
                    <th className="py-2 px-3 font-medium">Concepto</th>
                    <th className="py-2 px-3 font-medium text-right">
                      Cantidad
                    </th>
                    <th className="py-2 px-3 font-medium text-right">
                      Precio unit.
                    </th>
                    <th className="py-2 px-3 font-medium text-right">
                      Importe
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {papeleria.detalles?.map((d) => (
                    <tr key={d.idDetalle}>
                      <td className="py-2 px-3">{d.concepto}</td>
                      <td className="py-2 px-3 text-right">{d.cantidad}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {moneda.format(d.precioUnitario)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {moneda.format(d.precioExtendido)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end text-sm pt-1">
              <span className="text-slate-500 mr-2">Total:</span>
              <span className="font-bold tabular-nums">
                {moneda.format(totalDe(papeleria.detalles))}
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
      <DialogContent className="sm:max-w-md bg-white dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle>Nuevo artículo de papelería</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="space-y-2">
            <Label htmlFor="concepto-articulo">Concepto</Label>
            <Input
              id="concepto-articulo"
              maxLength={150}
              placeholder="Ej. Paquete de 500 hojas tamaño carta"
              value={form.concepto}
              onChange={(e) => setForm({ ...form, concepto: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="precio-articulo">Precio de referencia</Label>
            <Input
              id="precio-articulo"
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
            <p className="text-sm font-medium text-rose-600">{error}</p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {saving ? "Guardando..." : "Guardar artículo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
