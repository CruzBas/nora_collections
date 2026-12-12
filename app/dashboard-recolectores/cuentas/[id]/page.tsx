"use client";

import { use } from "react";
import PerfilDeudor from "@/app/components/perfil/perfil-deudor";

export default function CuentaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PerfilDeudor key={id} cuentaId={id} />;
}
