import { useEffect, useMemo, useState } from "react";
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

// ---- Helpers ----
const mensajeError = (err, fb) => {
  const m = err.response?.data?.message;
  return Array.isArray(m) ? m.join("\n") : m || fb;
};

const diasHasta = (fechaStr) => {
  if (!fechaStr) return null;
  const hoy = new Date();
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const fin = new Date(`${fechaStr.slice(0, 10)}T00:00:00`);
  return Math.round((fin - base) / 86400000);
};

const fmtFecha = (s) =>
  s
    ? new Date(`${s.slice(0, 10)}T00:00:00`).toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Sin fecha";

const totalItem = (it) => Number(it.Cantidad || 1) * Number(it.Costo || 0);

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================
export default function RenovacionLicencias() {
  const { user } = useAuth();
  const [licencias, setLicencias] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [departamentos, setDepartamentos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [recordatorios, setRecordatorios] = useState({
    60: true,
    30: true,
    7: true,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState(null); // null = crear, objeto = renovar/editar

  const anioActual = new Date().getFullYear();

  const cargarLicencias = () => {
    setLoading(true);
    api
      .get("/licencias")
      .then((res) => setLicencias(res.data))
      .catch((err) => {
        if (err.response?.status !== 401) {
          Swal.fire(
            "Error",
            mensajeError(err, "No se pudieron cargar las licencias"),
            "error",
          );
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    cargarLicencias();
    api.get("/licencias/tipos").then((r) => setTipos(r.data));
    api.get("/departamento").then((r) => setDepartamentos(r.data));
  }, []);

  // Enriquecer con días restantes, filtrar y agrupar
  const { grupos, proximo, gastoAnio, conCostoAnio } = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const conDias = licencias.map((l) => ({
      ...l,
      dias: diasHasta(l.FechaFin),
    }));

    const filtradas = conDias
      .filter((l) =>
        !q
          ? true
          : [
              l.Nombre,
              l.Proveedor,
              l.Referencia,
              l.tipo?.Nombre,
              l.departamento?.Nombre,
            ]
              .filter(Boolean)
              .some((v) => v.toLowerCase().includes(q)),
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
      l.FechaFin?.startsWith(`${anioActual}-`),
    );
    const gasto = delAnio.reduce((acc, l) => acc + totalItem(l), 0);
    const cantCosto = delAnio.filter((l) => totalItem(l) > 0).length;

    return {
      grupos: gruposActivos,
      proximo: prox,
      gastoAnio: gasto,
      conCostoAnio: cantCosto,
    };
  }, [licencias, busqueda, anioActual]);

  const abrirCrear = () => {
    setEditando(null);
    setModalOpen(true);
  };

  const abrirRenovar = (item) => {
    setEditando(item);
    setModalOpen(true);
  };

  const handleEliminar = (item) => {
    Swal.fire({
      title: "¿Eliminar registro?",
      text: `Se eliminará "${item.Nombre}".`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#e11d48",
    }).then((r) => {
      if (!r.isConfirmed) return;
      api
        .delete(`/licencias/${item.IdGasto}`)
        .then(() => {
          setModalOpen(false);
          Swal.fire("Eliminado", "Registro eliminado correctamente", "success");
          cargarLicencias();
        })
        .catch((err) =>
          Swal.fire("Error", mensajeError(err, "No se pudo eliminar"), "error"),
        );
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-700 text-white">
              <KeyRound size={18} />
            </div>
            <h1 className="text-lg font-semibold text-slate-900">
              Renovación de licencias
            </h1>
          </div>
          <button
            onClick={abrirCrear}
            className="flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:ring-offset-2"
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
                      onClick={() =>
                        setRecordatorios((r) => ({ ...r, [d]: !r[d] }))
                      }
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
        onOpenChange={setModalOpen}
        editando={editando}
        tipos={tipos}
        departamentos={departamentos}
        deptoDefault={user?.Id_Departamento ?? ""}
        onTipoCreado={(nuevo) =>
          setTipos((prev) =>
            [...prev, nuevo].sort((a, b) => a.Nombre.localeCompare(b.Nombre)),
          )
        }
        onGuardado={cargarLicencias}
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
  const progreso =
    item.dias === null
      ? 0
      : item.dias < 0
        ? 100
        : Math.max(6, 100 - Math.min(item.dias, 180) / 1.8);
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
  onOpenChange,
  editando,
  tipos,
  departamentos,
  deptoDefault,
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
            Costo: editando.Costo ?? "",
            FechaInicio: editando.FechaInicio?.slice(0, 10) ?? "",
            FechaFin: editando.FechaFin?.slice(0, 10) ?? "",
            Observaciones: editando.Observaciones ?? "",
          }
        : { ...FORM_VACIO, IdDepartamento: String(deptoDefault || "") },
    );
  }, [open, editando, deptoDefault]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const crearNuevoTipo = async () => {
    const { value: nombre } = await Swal.fire({
      title: "Nuevo tipo de gasto / licencia",
      input: "text",
      inputPlaceholder: "Ej. Licencia, Dominio, Servicio, Predial...",
      showCancelButton: true,
      confirmButtonText: "Guardar",
      cancelButtonText: "Cancelar",
    });
    if (!nombre?.trim()) return;

    api
      .post("/licencias/tipos", { Nombre: nombre.trim() })
      .then((res) => {
        onTipoCreado(res.data);
        set("IdTipo", String(res.data.IdTipo));
      })
      .catch((err) =>
        Swal.fire(
          "Error",
          mensajeError(err, "No se pudo crear el tipo"),
          "error",
        ),
      );
  };

  const handleGuardar = () => {
    if (!form.IdTipo || !form.IdDepartamento || !form.Nombre.trim()) {
      return Swal.fire(
        "Faltan datos",
        "Tipo, departamento y nombre son obligatorios",
        "warning",
      );
    }
    if (form.FechaInicio && form.FechaFin && form.FechaFin < form.FechaInicio) {
      return Swal.fire(
        "Fechas inválidas",
        "La fecha fin no puede ser menor a la fecha inicio",
        "warning",
      );
    }

    const payload = {
      IdTipo: Number(form.IdTipo),
      IdDepartamento: Number(form.IdDepartamento),
      Nombre: form.Nombre.trim(),
      Referencia: form.Referencia.trim() || undefined,
      Proveedor: form.Proveedor.trim() || undefined,
      Cantidad: Number(form.Cantidad),
      Costo: Number(form.Costo || 0),
      FechaInicio: form.FechaInicio || undefined,
      FechaFin: form.FechaFin || undefined,
      Observaciones: form.Observaciones.trim() || undefined,
    };

    setSaving(true);
    const req = editando
      ? api.patch(`/licencias/${editando.IdGasto}`, payload)
      : api.post("/licencias", payload);

    req
      .then(() => {
        onOpenChange(false);
        Swal.fire(
          "Guardado",
          editando ? "Licencia actualizada" : "Licencia registrada",
          "success",
        );
        onGuardado();
      })
      .catch((err) =>
        Swal.fire("Error", mensajeError(err, "No se pudo guardar"), "error"),
      )
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
              Number(form.Cantidad || 0) * Number(form.Costo || 0),
            )}
          </strong>
        </div>

        <DialogFooter className="flex sm:justify-between gap-2">
          <div>
            {editando && (
              <Button
                type="button"
                variant="ghost"
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                onClick={() => onEliminar(editando)}
              >
                <Trash2 size={15} className="mr-1.5" /> Eliminar
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleGuardar}
              disabled={saving}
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
