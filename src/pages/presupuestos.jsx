import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { motion, AnimatePresence } from "framer-motion";
import Swal from "sweetalert2";
import api from "../api/axios.js";
import { XCircle, CheckCircle } from "lucide-react";

function PresupuestosManager() {
  const [presupuestos, setPresupuestos] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Modal Crear/Ver Presupuesto
  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [modalVerOpen, setModalVerOpen] = useState(false);
  const [presupuestoSeleccionado, setPresupuestoSeleccionado] = useState(null);

  // Paso activo del creador (1: Periodo, 2: Partidas)
  const [paso, setPaso] = useState(1);

  //Filtrar presupuestos por estado: todos, aprobado, borrador
  const [filtroEstado, setFiltroEstado] = useState("todos");

  // Estado local para idPeriodo (almacena el ID como NÚMERO)
  const [idPeriodo, setIdPeriodo] = useState(null);
  const [detalles, setDetalles] = useState([]);
  //importar excel
  const inputExcelRef = useRef(null);

  // Campos temporales para la partida actual
  const [partidaTemporal, setPartidaTemporal] = useState({
    id_categoria: "",
    concepto: "",
    monto_asignado: "",
    descripcion: "",
  });
  const [mostrarModalConfirmacion, setMostrarModalConfirmacion] =
    useState(false);
  const [enviando, setEnviando] = useState(false);

  const [idEditando, setIdEditando] = useState(null);

  useEffect(() => {
    cargarDatosIniciales();
  }, []);

  const getId = (
    obj,
    keys = [
      "id",
      "Id",
      "id_periodo",
      "Id_Periodo",
      "id_categoria",
      "Id_Categoria",
    ],
  ) => {
    if (!obj) return null;
    const key = keys.find((k) => obj[k] !== undefined && obj[k] !== null);
    return key ? Number(obj[key]) : null;
  };

  // Helper único y directo para obtener ID numérico del periodo
  const obtenerIdPeriodo = (p) => {
    if (!p) return null;
    const val = p.Id_Periodos ?? p.id_periodo ?? p.Id_Periodo ?? p.id ?? p.Id;
    if (val === undefined || val === null) return null;
    const num = Number(val);
    return Number.isNaN(num) ? null : num;
  };

  const getNombrePeriodo = (p) => {
    if (!p) return "Periodo no especificado";
    return (
      p.nombre ||
      p.Nombre ||
      p.descripcion ||
      p.Descripcion ||
      `Periodo Fiscal #${obtenerIdPeriodo(p)}`
    );
  };

  const obtenerIdCategoria = (c) => {
    if (!c) return null;
    const val = c.id_categoria ?? c.Id_Categoria ?? c.id ?? c.Id;
    return val !== undefined && val !== null ? Number(val) : null;
  };

  const getNombreCategoria = (id) => {
    const cat = categorias.find((c) => obtenerIdCategoria(c) === Number(id));
    return cat
      ? cat.Nombre || cat.nombre || `Categoría #${id}`
      : `Categoría #${id}`;
  };

  const cargarDatosIniciales = async () => {
    setCargando(true);
    try {
      const [resPresupuestos, resPeriodos, resCategorias] = await Promise.all([
        api.get("/presupuesto").catch(() => ({ data: [] })),
        api
          .get("/periodos-fiscales")
          .catch(() => api.get("/periodo"))
          .catch(() => ({ data: [] })),
        api.get("/categoria-gasto").catch(() => ({ data: [] })),
      ]);

      const listaPresupuestos = Array.isArray(resPresupuestos.data)
        ? resPresupuestos.data
        : resPresupuestos.data?.data || [];
      const listaPeriodos = Array.isArray(resPeriodos.data)
        ? resPeriodos.data
        : resPeriodos.data?.data || [];
      const listaCategorias = Array.isArray(resCategorias.data)
        ? resCategorias.data
        : resCategorias.data?.data || [];

      setPresupuestos(listaPresupuestos);
      setPeriodos(listaPeriodos);
      setCategorias(listaCategorias);
    } catch (error) {
      console.error("Error al cargar datos:", error);
      Swal.fire({
        icon: "error",
        title: "Error de carga",
        text: "No se pudieron obtener los datos iniciales.",
      });
    } finally {
      setCargando(false);
    }
  };

  const handleResetForm = () => {
    const primerPeriodo =
      periodos.length > 0 ? obtenerIdPeriodo(periodos[0]) : null;
    setIdPeriodo(primerPeriodo);
    setDetalles([]);
    setPartidaTemporal({
      id_categoria: "",
      concepto: "",
      monto_asignado: "",
      descripcion: "",
    });
    setPaso(1);
  };

  const handleAbrirCrear = () => {
    setIdEditando(null);
    handleResetForm();
    setModalCrearOpen(true);
  };

  const handleAbrirEditar = (presupuesto) => {
    if (!presupuesto) return;
    setIdEditando(
      getId(presupuesto, ["id_presupuesto", "Id_Presupuesto", "id", "Id"]),
    );
    setIdPeriodo(getId(presupuesto, ["id_periodo", "Id_Periodo"]));
    setDetalles(
      (presupuesto.detalles || []).map((d) => ({
        id_categoria: Number(d.id_categoria ?? d.Id_Categoria),
        monto_asignado: Number(d.monto_asignado ?? d.Monto_Asignado),
        descripcion: d.descripcion ?? d.Descripcion ?? "",
      })),
    );
    setPartidaTemporal({
      id_categoria: "",
      concepto: "",
      monto_asignado: "",
      descripcion: "",
    });
    setPaso(2); // entra directo a las partidas; "Volver a Periodo" permite cambiarlo
    setModalVerOpen(false);
    setModalCrearOpen(true);
  };
  const handleCargarExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const form = new FormData();
    form.append("file", file);

    try {
      const { data } = await api.post("/presupuesto/import/excel", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (data.detalles.length) {
        setDetalles((prev) => [...prev, ...data.detalles]);
      }
      if (data.errores.length) {
        Swal.fire({
          icon: "warning",
          title: `Se omitieron ${data.errores.length} filas`,
          html: data.errores.join("<br>"),
        });
      }
    } catch (err) {
      Swal.fire(
        "Error",
        err?.response?.data?.message ?? "No se pudo importar el archivo.",
        "error",
      );
    } finally {
      e.target.value = ""; // permite volver a subir el mismo archivo
    }
  };

  const handleAgregarPartida = (e) => {
    e.preventDefault();
    console.log(JSON.stringify(partidaTemporal));
    if (
      !partidaTemporal.id_categoria ||
      !partidaTemporal.concepto ||
      !partidaTemporal.monto_asignado ||
      !partidaTemporal.descripcion
    ) {
      Swal.fire({
        icon: "warning",
        title: "Campos incompletos",
        text: "Por favor completa todos los campos de la partida.",
        confirmColor: "#059669",
      });
      return;
    }

    const nuevaPartida = {
      id_categoria: parseInt(partidaTemporal.id_categoria, 10),
      concepto: partidaTemporal.concepto,
      monto_asignado: parseFloat(partidaTemporal.monto_asignado),
      descripcion: partidaTemporal.descripcion,
    };

    setDetalles([...detalles, nuevaPartida]);
    setPartidaTemporal({
      id_categoria: "",
      concepto: "",
      monto_asignado: "",
      descripcion: "",
    });
  };

  const handleEliminarPartida = (index) => {
    setDetalles(detalles.filter((_, i) => i !== index));
  };

  const handleGuardarPresupuesto = async () => {
    const parsedIdPeriodo = Number(idPeriodo);

    if (!parsedIdPeriodo || isNaN(parsedIdPeriodo) || parsedIdPeriodo <= 0) {
      Swal.fire({
        icon: "warning",
        title: "Periodo no válido",
        text: "Por favor selecciona un periodo fiscal válido.",
        confirmColor: "#059669",
      });
      return;
    }

    if (detalles.length === 0) {
      Swal.fire({
        icon: "warning",
        title: "Sin partidas",
        text: "Debes agregar al menos una partida antes de guardar.",
        confirmColor: "#059669",
      });
      return;
    }

    const payload = {
      id_periodo: parsedIdPeriodo,
      detalles: detalles.map((d) => ({
        id_categoria: parseInt(d.id_categoria, 10),
        concepto: d.concepto,
        monto_asignado: parseFloat(d.monto_asignado),
        descripcion: d.descripcion,
      })),
    };

    const esEdicion = Boolean(idEditando);

    try {
      if (esEdicion) {
        await api.put(`/presupuesto/${idEditando}/detalles`, payload);
      } else {
        await api.post("/presupuesto", payload);
      }
      setModalCrearOpen(false);
      setIdEditando(null);
      Swal.fire({
        icon: "success",
        title: "¡Guardado!",
        text: esEdicion
          ? "Los cambios se guardaron correctamente."
          : "El presupuesto ha sido registrado correctamente.",
        timer: 2000,
        showConfirmButton: false,
      });
      cargarDatosIniciales();
    } catch (error) {
      Swal.fire({
        icon: "error",
        title: "Error al guardar",
        text: error.response?.data?.message || error.message,
      });
    }
  };

  const totalCalculado = detalles.reduce(
    (acc, curr) => acc + (curr.monto_asignado || 0),
    0,
  );

  const formatearMoneda = (monto) => {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
    }).format(monto || 0);
  };

  // Función para eliminar una partida individual desde el modal de detalle
  const handleEliminarDetalle = async (idDetalle) => {
    if (!idDetalle) {
      Swal.fire({
        icon: "warning",
        title: "Error",
        text: "No se encontró el ID de la partida a eliminar.",
      });
      return;
    }

    const result = await Swal.fire({
      title: "¿Estás seguro?",
      text: "¿Deseas eliminar esta partida presupuestaria?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
    });

    if (!result.isConfirmed) return;

    try {
      await api.delete(`/presupuesto/detalle/${idDetalle}`);

      const nuevosDetalles = presupuestoSeleccionado.detalles.filter(
        (d) => getId(d, ["id_detalle", "Id_Detalle", "id", "Id"]) !== idDetalle,
      );

      const presupuestoActualizado = {
        ...presupuestoSeleccionado,
        detalles: nuevosDetalles,
      };

      setPresupuestoSeleccionado(presupuestoActualizado);

      setPresupuestos((prev) =>
        prev.map((p) => {
          const idPres = getId(p, [
            "id_presupuesto",
            "Id_Presupuesto",
            "id",
            "Id",
          ]);
          const idPresSel = getId(presupuestoSeleccionado, [
            "id_presupuesto",
            "Id_Presupuesto",
            "id",
            "Id",
          ]);
          return idPres === idPresSel ? presupuestoActualizado : p;
        }),
      );

      Swal.fire({
        icon: "success",
        title: "Eliminada",
        text: "La partida ha sido eliminada con éxito.",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error("Error al eliminar la partida:", error);
      Swal.fire({
        icon: "error",
        title: "Error al eliminar",
        text: error.response?.data?.message || error.message,
      });
    }
  };

  const handleToggleAprobar = async (presupuesto, debeAprobar) => {
    if (!presupuesto) return;

    // Obtenemos el ID del presupuesto dinámicamente
    const idPresupuesto =
      presupuesto.id_presupuesto ||
      presupuesto.Id_Presupuesto ||
      presupuesto.id ||
      presupuesto.Id;
    const nuevoEstado = debeAprobar ? "enviado" : "borrador";
    setEnviando(true); //boton envio
    try {
      // Petición PUT con Axios
      await api.put(`/presupuesto/${idPresupuesto}`, {
        Estado: nuevoEstado,
      });

      // Actualizamos el estado del modal localmente
      setPresupuestoSeleccionado((prev) => ({
        ...prev,
        Estado: nuevoEstado,
        estado: nuevoEstado,
      }));

      // Actualizamos la lista principal si existe
      if (typeof setPresupuestos === "function") {
        setPresupuestos((prev) =>
          prev.map((p) => {
            const idP = p.id_presupuesto || p.Id_Presupuesto || p.id || p.Id;
            return Number(idP) === Number(idPresupuesto)
              ? { ...p, Estado: nuevoEstado, estado: nuevoEstado }
              : p;
          }),
        );
      }
      setMostrarModalConfirmacion(false);
    } catch (error) {
      console.error("Error al actualizar el estado del presupuesto:", error);
    } finally {
      setEnviando(false);
    }
  };
  const estadoTexto =
    presupuestoSeleccionado?.estado || presupuestoSeleccionado?.Estado || "";
  const estadosEnviados = [
    "enviado",
    "enviada",
    "en_revision",
    "aprobado",
    "aprobada",
    "rechazado",
  ];
  const estaEnviado = estadosEnviados.includes(estadoTexto?.toLowerCase());
  const esBorrador = estadoTexto.toLowerCase() === "borrador";
  const estaRechazado = estadoTexto.toLowerCase() === "rechazado";

  const verde = {
    color: "text-green-600 dark:text-green-400",
    Icono: CheckCircle,
  };
  const rojo = { color: "text-red-600 dark:text-red-400", Icono: XCircle };
  const neutro = { color: "text-slate-900 dark:text-white", Icono: null };

  const getEstilos = (estado, solicitado, aprobado) => {
    switch (estado) {
      case "enviado":
        return { solicitado: verde, aprobado: neutro };
      case "aprobado":
        return solicitado === aprobado
          ? { solicitado: verde, aprobado: verde }
          : { solicitado: rojo, aprobado: verde };
      case "rechazado":
        return { solicitado: rojo, aprobado: rojo };
      default:
        return { solicitado: neutro, aprobado: neutro };
    }
  };

  const Monto = ({ valor, estilo, className = "text-xl mt-2" }) => {
    const { Icono, color } = estilo;
    return (
      <p className={`flex items-center gap-2 font-black ${className} ${color}`}>
        {Icono && <Icono className="w-5 h-5" />}
        {formatearMoneda(valor)}
      </p>
    );
  };
  const Diferencia = ({ solicitado, aprobado, className = "text-sm mt-2" }) => {
    const diferencia = solicitado - aprobado;
    const estilo = diferencia > 0 ? rojo : diferencia < 0 ? verde : neutro;
    const { Icono, color } = estilo;
    return (
      <p
        className={`flex items-center gap-2 font-semibold ${className} ${color}`}
      >
        {Icono && <Icono className="w-4 h-4" />}
        Diferencia: -{formatearMoneda(Math.abs(diferencia))}
      </p>
    );
  };

  const descargar = async (id, tipo) => {
    try {
      const res = await api.get(`/presupuesto/${id}/export/${tipo}`, {
        responseType: "blob", // clave: recibir el archivo como binario
      });

      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `presupuesto-${id}.${tipo === "excel" ? "xlsx" : "pdf"}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      Swal.fire("Error", "No se pudo descargar el archivo", "error");
    }
  };
  return (
    <div className="p-8 max-w-7xl mx-auto min-h-screen bg-slate-50/50 dark:bg-slate-950">
      {/* Encabezado Principal */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Gestión de Presupuestos
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Planeación, distribución y control presupuestal por periodo fiscal.
          </p>
        </div>

        <Button
          onClick={handleAbrirCrear}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-600/20 rounded-full px-5 py-6 flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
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
          Nuevo Presupuesto
        </Button>
      </div>
      {/* Listado Principal */}
      {cargando ? (
        <div className="text-center py-20 text-slate-400">
          Cargando datos...
        </div>
      ) : presupuestos.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
          <p className="text-slate-500 font-medium">
            No hay presupuestos cargados aún.
          </p>
          <Button
            variant="link"
            onClick={handleAbrirCrear}
            className="text-emerald-600 mt-2"
          >
            + Crear el primero
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {presupuestos.map((item, idx) => {
            const estado = (item.Estado || item.estado || "").toLowerCase();

            const totalSolicitado =
              item.detalles?.reduce(
                (a, b) => a + Number(b.monto_asignado || b.Monto_Asignado || 0),
                0,
              ) || Number(item.Monto_Asignado || 0);

            const totalAprobado =
              item.detalles?.reduce(
                (a, b) => a + Number(b.monto_aprobado || b.Monto_Aprobado || 0),
                0,
              ) || Number(item.Monto_Aprobado || 0);

            const estilos = getEstilos(estado, totalSolicitado, totalAprobado);

            return (
              <motion.div
                key={idx}
                whileHover={{ y: -4 }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
                onClick={() => {
                  setPresupuestoSeleccionado(item);
                  setModalVerOpen(true);
                }}
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Periodo #
                      {item.id_periodo || item.Id_Periodo || item.Id_Periodos}
                    </span>
                    <span className="text-xs text-slate-400">
                      {item.detalles?.length || 0} partidas
                    </span>
                  </div>

                  <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 mb-1">
                    {item.periodo?.Nombre ||
                      item.periodo?.nombre ||
                      "Presupuesto Fiscal"}
                  </h3>

                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full">
                    {item.Estado || item.estado || "Sin estado"}
                  </span>

                  <Monto valor={totalSolicitado} estilo={estilos.solicitado} />
                  <Monto valor={totalAprobado} estilo={estilos.aprobado} />
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs text-emerald-600 font-semibold">
                  <span>Ver desglose completo</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
      {/* ================= MODAL CREAR ================= */}
      <Dialog open={modalCrearOpen} onOpenChange={setModalCrearOpen}>
        <DialogContent className="!max-w-[850px] !w-[95vw] max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 rounded-2xl border-none shadow-2xl">
          {/* Encabezado Fijo */}
          <div className="bg-slate-900 text-white p-6 shrink-0">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">
                {idEditando ? "Editar Presupuesto" : "Crear Nuevo Presupuesto"}
              </h2>{" "}
              <span className="text-xs bg-slate-800 text-slate-300 px-3 py-1 rounded-full border border-slate-700">
                Paso {paso} de 2
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs font-semibold">
              <div
                className={`p-3 rounded-lg border flex items-center gap-2 ${paso === 1 ? "border-emerald-500 bg-emerald-50/10 text-emerald-400" : "border-slate-800 text-slate-500"}`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${paso === 1 ? "bg-emerald-500 text-slate-950 font-bold" : "bg-slate-800 text-slate-400"}`}
                >
                  1
                </span>
                Seleccionar Periodo
              </div>
              <div
                className={`p-3 rounded-lg border flex items-center gap-2 ${paso === 2 ? "border-emerald-500 bg-emerald-50/10 text-emerald-400" : "border-slate-800 text-slate-500"}`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${paso === 2 ? "bg-emerald-500 text-slate-950 font-bold" : "bg-slate-800 text-slate-400"}`}
                >
                  2
                </span>
                Cargar Partidas ({detalles.length})
              </div>
            </div>
          </div>

          {/* Cuerpo con Scroll Vertical — min-h-0 es la clave: sin esto, este div
            nunca se encoge y el contenido se recorta en vez de hacer scroll */}
          <div className="p-6 md:p-8 overflow-y-auto flex-1 min-h-0">
            <AnimatePresence mode="wait">
              {paso === 1 && (
                <motion.div
                  key="paso1"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="space-y-4 py-2"
                >
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block">
                    Selecciona el Periodo Fiscal:
                  </label>

                  {periodos.length > 0 ? (
                    <div className="space-y-4">
                      <select
                        className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-medium focus:ring-2 focus:ring-emerald-500"
                        value={idPeriodo ?? ""}
                        onChange={(e) => setIdPeriodo(Number(e.target.value))}
                      >
                        <option value="" disabled>
                          -- Elige un periodo fiscal --
                        </option>
                        {periodos.map((p) => {
                          const idP = obtenerIdPeriodo(p);
                          return (
                            <option key={idP} value={idP}>
                              {getNombrePeriodo(p)} (ID: {idP})
                            </option>
                          );
                        })}
                      </select>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[260px] overflow-y-auto pr-1">
                        {periodos.map((p) => {
                          const idP = obtenerIdPeriodo(p);
                          const esSeleccionado =
                            idPeriodo !== null &&
                            Number(idPeriodo) === Number(idP);
                          return (
                            <div
                              key={idP}
                              onClick={() => setIdPeriodo(Number(idP))}
                              className={`p-4 rounded-xl border cursor-pointer transition-all flex justify-between items-center ${
                                esSeleccionado
                                  ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 shadow-sm ring-1 ring-emerald-500"
                                  : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                              }`}
                            >
                              <div className="truncate pr-2">
                                <p
                                  className="font-bold text-sm text-slate-800 dark:text-white truncate"
                                  title={getNombrePeriodo(p)}
                                >
                                  {getNombrePeriodo(p)}
                                </p>
                                <p className="text-xs text-slate-400 mt-0.5">
                                  ID del Periodo:{" "}
                                  <span className="font-mono">{idP}</span>
                                </p>
                              </div>
                              <div
                                className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center ${esSeleccionado ? "border-emerald-500 bg-emerald-500" : "border-slate-300"}`}
                              >
                                {esSeleccionado && (
                                  <div className="w-2 h-2 rounded-full bg-white" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                      No se encontraron periodos fiscales disponibles.
                    </div>
                  )}

                  <div className="flex justify-end pt-6 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      disabled={!idPeriodo}
                      onClick={() => setPaso(2)}
                      className="bg-slate-900 text-white hover:bg-slate-800 px-8"
                    >
                      Siguiente: Agregar Partidas →
                    </Button>
                  </div>
                </motion.div>
              )}

              {paso === 2 && (
                <motion.div
                  key="paso2"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-6"
                >
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Nueva Partida Presupuestaria
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center w-full">
                      <div className="md:col-span-3">
                        <select
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs focus:ring-2 focus:ring-emerald-500"
                          value={partidaTemporal.id_categoria}
                          onChange={(e) =>
                            setPartidaTemporal({
                              ...partidaTemporal,
                              id_categoria: e.target.value,
                            })
                          }
                        >
                          <option value="">Selecciona Categoría...</option>
                          {categorias.map((c) => {
                            const idCat = obtenerIdCategoria(c);
                            return (
                              <option key={idCat} value={idCat}>
                                {c.Nombre || c.nombre || `Categoría #${idCat}`}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <Input
                          placeholder="Concepto"
                          className="h-10 text-xs"
                          value={partidaTemporal.concepto}
                          onChange={(e) =>
                            setPartidaTemporal({
                              ...partidaTemporal,
                              concepto: e.target.value,
                            })
                          }
                        />
                      </div>

                      <div className="md:col-span-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Monto ($)"
                          className="h-10 text-xs"
                          value={partidaTemporal.monto_asignado}
                          onChange={(e) =>
                            setPartidaTemporal({
                              ...partidaTemporal,
                              monto_asignado: e.target.value,
                            })
                          }
                        />
                      </div>

                      <div className="md:col-span-5">
                        <Input
                          placeholder="Descripción detallada..."
                          className="h-10 text-xs"
                          value={partidaTemporal.descripcion}
                          onChange={(e) =>
                            setPartidaTemporal({
                              ...partidaTemporal,
                              descripcion: e.target.value,
                            })
                          }
                        />
                      </div>

                      <div className="md:col-span-12 flex justify-end">
                        <input
                          ref={inputExcelRef}
                          type="file"
                          accept=".xlsx"
                          onChange={handleCargarExcel}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => inputExcelRef.current?.click()}
                        >
                          Importar Excel
                        </Button>
                        <Button
                          type="button"
                          onClick={handleAgregarPartida}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-6 h-9"
                        >
                          + Añadir Item a la Lista
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="max-h-[260px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <Table className="w-full min-w-[650px]">
                      <TableHeader className="bg-slate-50 dark:bg-slate-950 sticky top-0 z-10">
                        <TableRow>
                          <TableHead className="text-xs">Categoría</TableHead>
                          <TableHead className="text-xs">Concepto</TableHead>
                          <TableHead className="text-xs">Descripción</TableHead>
                          <TableHead className="text-xs text-right">
                            Monto Asignado
                          </TableHead>
                          <TableHead className="w-[50px]"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detalles.length > 0 ? (
                          detalles.map((d, index) => (
                            <TableRow key={index}>
                              <TableCell
                                className="text-xs font-bold truncate max-w-[140px]"
                                title={getNombreCategoria(d.id_categoria)}
                              >
                                {getNombreCategoria(d.id_categoria)}
                              </TableCell>
                              <TableCell
                                className="text-xs truncate max-w-[220px]"
                                title={d.concepto}
                              >
                                {d.concepto}
                              </TableCell>
                              <TableCell
                                className="text-xs truncate max-w-[220px]"
                                title={d.descripcion}
                              >
                                {d.descripcion}
                              </TableCell>
                              <TableCell className="text-xs text-right font-semibold whitespace-nowrap">
                                {formatearMoneda(d.monto_asignado)}
                              </TableCell>
                              <TableCell className="text-center">
                                <button
                                  onClick={() => handleEliminarPartida(index)}
                                  className="text-red-500 hover:text-red-700 p-1 font-bold"
                                  title="Eliminar partida"
                                >
                                  ✕
                                </button>
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell
                              colSpan={4}
                              className="text-center py-8 text-xs text-slate-400"
                            >
                              Aún no has agregado partidas. Usa el panel
                              superior para cargar ítems.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footer fijo — separado del área con scroll, así nunca se recorta */}
          {paso === 2 && (
            <div className="flex justify-between items-center px-6 md:px-8 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
              <div>
                <p className="text-xs text-slate-400 uppercase font-bold">
                  Total Asignado
                </p>
                <p className="text-2xl font-black text-slate-900 dark:text-white">
                  {formatearMoneda(totalCalculado)}
                </p>
              </div>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setPaso(1)}>
                  ← Volver a Periodo
                </Button>
                <Button
                  disabled={detalles.length === 0}
                  onClick={handleGuardarPresupuesto}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6"
                >
                  {idEditando ? "Guardar cambios" : "Guardar Presupuesto"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* ================= MODAL VISTA DETALLADA ================= */}
      <Dialog open={modalVerOpen} onOpenChange={setModalVerOpen}>
        <DialogContent className="!max-w-[680px] !w-[90vw] max-h-[85vh] bg-white dark:bg-slate-900 rounded-2xl p-0 overflow-hidden flex flex-col border-none shadow-2xl">
          {presupuestoSeleccionado &&
            (() => {
              const estadoSel = (
                presupuestoSeleccionado.Estado ||
                presupuestoSeleccionado.estado ||
                ""
              ).toLowerCase();

              const totalSolicitado =
                presupuestoSeleccionado.detalles?.reduce(
                  (a, b) =>
                    a + Number(b.monto_asignado || b.Monto_Asignado || 0),
                  0,
                ) || Number(presupuestoSeleccionado.Monto_Asignado || 0);

              const totalAprobado =
                presupuestoSeleccionado.detalles?.reduce(
                  (a, b) =>
                    a + Number(b.monto_aprobado || b.Monto_Aprobado || 0),
                  0,
                ) || Number(presupuestoSeleccionado.Monto_Aprobado || 0);

              const estilos = getEstilos(
                estadoSel,
                totalSolicitado,
                totalAprobado,
              );

              return (
                <>
                  {/* Header y Cuerpo de la Tabla */}
                  <div className="p-5 md:p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 flex justify-between items-start shrink-0">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                          Periodo #
                          {presupuestoSeleccionado.id_periodo ||
                            presupuestoSeleccionado.Id_Periodo}
                        </span>

                        {/* Badge de Estado */}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            estaEnviado
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                              : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                          }`}
                        >
                          {estaEnviado ? "● Enviado" : "○ Pendiente"}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1.5 leading-tight">
                        {presupuestoSeleccionado.periodo?.Nombre ||
                          presupuestoSeleccionado.periodo?.nombre ||
                          "Detalle del Presupuesto"}
                      </h2>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Total Presupuestado
                      </span>
                      <Monto
                        valor={totalSolicitado}
                        estilo={estilos.solicitado}
                        className="text-base mt-1 justify-end"
                      />
                      <Monto
                        valor={totalAprobado}
                        estilo={estilos.aprobado}
                        className="text-base mt-1 justify-end"
                      />
                      <Diferencia
                        solicitado={totalSolicitado}
                        aprobado={totalAprobado}
                        className="text-xs mt-1 justify-end"
                      />
                    </div>
                  </div>

                  {/* Tabla de Partidas con Scroll Interno */}
                  <div className="p-5 md:p-6 flex-1 overflow-y-auto">
                    <div className="max-h-[280px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <Table className="w-full text-xs">
                        <TableHeader className="bg-slate-100 dark:bg-slate-950 sticky top-0 z-10">
                          <TableRow className="h-8">
                            <TableHead className="text-[11px] h-8 py-1">
                              Categoría
                            </TableHead>
                            <TableHead className="text-[11px] h-8 py-1">
                              Descripción
                            </TableHead>
                            <TableHead className="text-[11px] h-8 py-1 text-right">
                              Monto solicitado
                            </TableHead>
                            <TableHead className="text-[11px] h-8 py-1 text-right">
                              Monto aprobado
                            </TableHead>
                            <TableHead className="w-[35px] h-8 py-1"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {presupuestoSeleccionado.detalles &&
                          presupuestoSeleccionado.detalles.length > 0 ? (
                            presupuestoSeleccionado.detalles.map((d, index) => {
                              const idDetalle = getId(d, [
                                "id_detalle",
                                "Id_Detalle",
                                "id",
                                "Id",
                              ]);
                              return (
                                <TableRow key={index} className="h-8">
                                  <TableCell className="py-1.5 font-bold">
                                    {getNombreCategoria(
                                      d.id_categoria || d.Id_Categoria,
                                    )}
                                  </TableCell>
                                  <TableCell className="py-1.5 text-slate-500 truncate max-w-[200px]">
                                    {d.descripcion ||
                                      d.Descripcion ||
                                      "Sin descripción"}
                                  </TableCell>
                                  <TableCell className="py-1.5 text-right font-semibold">
                                    {formatearMoneda(
                                      d.monto_asignado || d.Monto_Asignado,
                                    )}
                                  </TableCell>
                                  <TableCell className="py-1.5 text-right font-semibold">
                                    {formatearMoneda(
                                      d.monto_aprobado || d.Monto_Aprobado,
                                    )}
                                  </TableCell>
                                  <TableCell className="py-1.5 text-center">
                                    <button
                                      onClick={() =>
                                        handleEliminarDetalle(idDetalle)
                                      }
                                      className="text-slate-400 hover:text-red-500 transition-colors p-0.5"
                                      title="Eliminar partida"
                                    >
                                      ✕
                                    </button>
                                  </TableCell>
                                </TableRow>
                              );
                            })
                          ) : (
                            <TableRow>
                              <TableCell
                                colSpan={4}
                                className="text-center py-6 text-slate-400 text-xs"
                              >
                                No hay partidas asignadas.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* Footer con Botón Dinámico de Aprobación */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                    <div className="flex gap-2">
                      {esBorrador && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={enviando}
                          onClick={() =>
                            handleAbrirEditar(presupuestoSeleccionado)
                          }
                          className="h-9 text-xs px-4"
                        >
                          ✎ Editar
                        </Button>
                      )}

                      <Button
                        type="button"
                        disabled={enviando || estaEnviado || estaRechazado}
                        onClick={() => setMostrarModalConfirmacion(true)}
                        className={`font-semibold text-xs px-5 h-9 rounded-lg flex items-center gap-2 shadow-sm transition-all active:scale-95 text-white disabled:opacity-50 disabled:cursor-not-allowed ${
                          estaEnviado
                            ? "bg-rose-600 hover:bg-rose-700 shadow-rose-500/20"
                            : "bg-blue-600 hover:bg-blue-700 shadow-blue-500/20"
                        }`}
                      >
                        {enviando ? (
                          <span>Enviando...</span>
                        ) : estaEnviado ? (
                          <>
                            <span>✕</span> Enviado
                          </>
                        ) : (
                          <>
                            <span>✓</span> Enviar presupuesto
                          </>
                        )}
                      </Button>
                    </div>

                    <button
                      className="h-9 text-xs px-4 inline-flex items-center justify-center gap-2 font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-800 hover:text-emerald-600 dark:hover:text-emerald-400 shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() =>
                        descargar(
                          presupuestoSeleccionado.Id_Presupuesto,
                          "excel",
                        )
                      }
                    >
                      Descargar Excel
                    </button>
                    <Button
                      variant="outline"
                      disabled={enviando}
                      onClick={() => setModalVerOpen(false)}
                      className="h-9 text-xs px-4 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:opacity-50"
                    >
                      Cerrar
                    </Button>
                  </div>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

      {mostrarModalConfirmacion && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[60]"
          onClick={() => !enviando && setMostrarModalConfirmacion(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {estaEnviado ? "¿Cancelar el envío?" : "¿Enviar presupuesto?"}
            </h3>
            <p className="text-sm text-slate-500">
              {estaEnviado
                ? "El presupuesto volverá a borrador y podrás editarlo de nuevo."
                : "Una vez enviado, pasará a revisión y ya no podrás editarlo."}
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={enviando}
                onClick={() => setMostrarModalConfirmacion(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={enviando}
                onClick={() =>
                  handleToggleAprobar(presupuestoSeleccionado, !estaEnviado)
                }
                className={`px-4 py-2 text-sm font-semibold text-white rounded-xl disabled:opacity-50 ${
                  estaEnviado
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {enviando ? "Enviando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PresupuestosManager;
