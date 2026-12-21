"use client"

import BarraSuperior from "@/app/components/barra-superior";
import TablaCartera from "@/app/components/tabla-cartera";
import { CuentaCartera, EtapaCobranza, Acuerdo } from "@/app/components/types";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { fetchCuentasCartera, fetchAcuerdos as fetchAcuerdosData, actualizarEtapaCuenta } from "@/lib/appdata";
import Card from "@/app/components/card";
import { formatColones } from "@/lib/formato";


export default function Cartera() {

    const [cuentas, setCuentas] = useState<CuentaCartera[]>([]);

    const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([]);

    const cargarDatos = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const [cuentasData, acuerdosData] = await Promise.all([
            fetchCuentasCartera(user.id),
            fetchAcuerdosData(user.id),
        ]);
        setCuentas(cuentasData);
        setAcuerdos(acuerdosData);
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

    // Cuentas en etapa de riesgo (Pre-legal)
    const cuentasRiesgoCritico = cuentas.filter(
        (cuenta) =>
            cuenta.etapa && cuenta.etapa.toLowerCase().replace(/[-_ ]/g, "") === "prelegal"
    );

    const riesgoCritico = cuentasRiesgoCritico.length;
    const acuerdosPago = acuerdos.length;

    const cambiarEtapa = async (
        id: string,
        etapa: EtapaCobranza
    ) => {
        // Optimistic update
        setCuentas((prev) =>
            prev.map((cuenta) =>
                cuenta.id === id
                    ? { ...cuenta, etapa }
                    : cuenta
            )
        );

        await actualizarEtapaCuenta(id, etapa);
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
                <TablaCartera
                    cuentas={cuentas}
                    onCambiarEtapa={cambiarEtapa}
                    onActualizarCuenta={actualizarCuenta}
                />
            </main>

        </div>


    );
}