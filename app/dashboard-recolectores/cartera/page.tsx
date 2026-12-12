"use client"

import BarraSuperior from "@/app/components/barra-superior";
import TablaCartera from "@/app/components/tabla-cartera";
import { CuentaCartera, EstadoCuenta, Acuerdo, ESTADO_RIESGO } from "@/app/components/types";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { fetchCuentasCartera, fetchAcuerdos as fetchAcuerdosData, actualizarEstadoCuenta, fetchEstados } from "@/lib/appdata";
import Card from "@/app/components/card";
import { formatColones } from "@/lib/formato";


export default function Cartera() {

    const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);

    const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([]);

    const [estados, setEstados] = useState<EstadoCuenta[]>([]);

    const [errorEstado, setErrorEstado] = useState<string | null>(null);

    const cargarDatos = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const [cuentasData, acuerdosData, estadosData] = await Promise.all([
            fetchCuentasCartera(user.id),
            fetchAcuerdosData(user.id),
            fetchEstados(),
        ]);
        setCuentas(cuentasData);
        setAcuerdos(acuerdosData);
        setEstados(estadosData);
    };

    useEffect(() => {
        cargarDatos();
    }, []);

    const cuentasActivas = cuentas.length;

    // Suma de montos de la cartera
    const montoCartera = cuentas.reduce(
        (total, cuenta) => total + Number(cuenta.saldoVencido),
        0
    );

    // Cuentas en riesgo: estado «Escalación legal»
    const riesgoCritico = cuentas.filter((cuenta) => cuenta.estado === ESTADO_RIESGO).length;
    const acuerdosPago = acuerdos.length;

    // Actualización optimista; si el servidor la rechaza (p. ej. sacar una
    // cuenta de «Cliente fallecido» sin ser admin) se revierte y se avisa.
    const cambiarEstado = async (id: string, estado: string) => {
        const anterior = cuentas.find((cuenta) => cuenta.id === id);
        if (!anterior) return;
        const estadoNombre = estados.find((e) => e.clave === estado)?.nombre ?? estado;

        setErrorEstado(null);
        setCuentas((prev) =>
            prev.map((cuenta) => (cuenta.id === id ? { ...cuenta, estado, estadoNombre } : cuenta))
        );

        const { error } = await actualizarEstadoCuenta(id, estado);
        if (error) {
            setCuentas((prev) =>
                prev.map((cuenta) =>
                    cuenta.id === id
                        ? { ...cuenta, estado: anterior.estado, estadoNombre: anterior.estadoNombre }
                        : cuenta
                )
            );
            setErrorEstado(`No se pudo cambiar el estado de ${anterior.cliente}: ${error.message}`);
        }
    };

    const actualizarCuenta = (id: string, updates: Partial<CuentaCartera>) => {
        setCuentas((prev) =>
            prev.map((cuenta) =>
                cuenta.id === id ? { ...cuenta, ...updates } : cuenta
            )
        );
    };

    return (
        <div className="flex flex-col flex-1 min-h-screen bg-nora-bg text-zinc-800 pb-12 select-none">
            <BarraSuperior
                pantalla={"Cartera"}
            />
            <main className="p-8 flex flex-col flex-1 gap-3">
                <h1 className="text-2xl font-semibold text-zinc-900">Cartera de clientes</h1>
                <h3 className="text-md text-zinc-900">Gestión y seguimiento de cuentas asignadas</h3>
                <div className="flex flex-row flex-wrap gap-4 mt-4 flex-1">
                    <Card
                        title="Total de cuentas"
                        value={cuentasActivas}
                        icon="groups"
                        footer=""
                        iconFooter=""
                        color="blue"
                    />

                    <Card
                        title="Monto por recuperar"
                        value={formatColones(montoCartera)}
                        icon="wallet"
                        footer=""
                        iconFooter=""
                        color="green"
                    />
                    <Card
                        title="Riesgo Crítico"
                        value={riesgoCritico}
                        icon="warning"
                        footer=""
                        iconFooter=""
                        color="red"
                    />
                    <Card
                        title="Promesas de pago"
                        value={acuerdosPago}
                        icon="handshake"
                        footer=""
                        iconFooter=""
                        color="red"
                    />
                </div>
                {errorEstado && (
                    <p role="alert" className="text-xs font-medium p-3 rounded-lg border bg-rose-50 border-rose-200 text-rose-700">
                        {errorEstado}
                    </p>
                )}
                <TablaCartera
                    cuentas={cuentas}
                    estados={estados}
                    onCambiarEstado={cambiarEstado}
                    onActualizarCuenta={actualizarCuenta}
                />
            </main>

        </div>


    );
}