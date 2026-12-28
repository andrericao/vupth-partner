import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { etapaAberta, minutosQueFaltam, porTempo, textoDoTempo } from "@lib/deixarAgindo";
import { formatServices } from "@lib/queueCard";
import type { AttendanceInQueue, ProfessionalWithQueue } from "@lib/types";

const ATUALIZA_A_CADA = 10_000;

function Pessoa({ a, sufixo = "", tempo }: { a: AttendanceInQueue; sufixo?: string; tempo?: string }) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <Text className="flex-1 font-heading text-sm text-vupth-textPrimary">
        {a.clientName}{" "}
        <Text className="font-body text-xs text-vupth-textSecondary">
          {formatServices(a.services ?? [])}
          {sufixo}
        </Text>
      </Text>
      {!!tempo && <Text className="font-mono text-xs text-vupth-textSecondary">{tempo}</Text>}
    </View>
  );
}

/** Filas do dono (mockup do deixar agindo, DEC-542): quem está em atendimento e quem está agindo. Só leitura. */
export function AgoraNaCadeira({ profissional }: { profissional: ProfessionalWithQueue }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), ATUALIZA_A_CADA);
    return () => clearInterval(t);
  }, []);

  const atual = profissional.current_attendance;
  const pausado = profissional.paused_attendance;
  const agindo = porTempo(profissional.processing_list ?? []);
  const etapa = etapaAberta(atual);
  const doAtual = etapa ? (etapa === "revisão" ? " · revisando" : " · no acabamento") : atual?.status === "PAUSED" ? " · pausado" : "";
  return (
    <View testID={`agora-na-cadeira-${profissional.id}`} className="border-t border-vupth-border px-4 py-3 gap-3">
      <View className="gap-1">
        <Text className="font-body text-xs text-vupth-textSecondary">Em atendimento</Text>
        {atual ? (
          <Pessoa a={atual} sufixo={doAtual} />
        ) : (
          <Text className="font-heading text-sm text-vupth-textPrimary">Ninguém</Text>
        )}
        {pausado && <Pessoa a={pausado} sufixo=" · pausado" />}
      </View>
      <View className="gap-1">
        <Text className="font-body text-xs text-vupth-textSecondary">Agindo ({agindo.length})</Text>
        {agindo.length === 0 && <Text className="font-body text-xs text-vupth-textSecondary">Ninguém agora.</Text>}
        {agindo.map((a) => (
          <Pessoa key={a.id} a={a} tempo={textoDoTempo(minutosQueFaltam(a.processing?.ends_at, agora))} />
        ))}
      </View>
    </View>
  );
}
