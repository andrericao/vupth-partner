import { Pressable, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { Anel } from "@components/Anel";
import { Avatar } from "@components/Avatar";
import { NwButton } from "@components/nw/Button";
import { useAgora } from "@hooks/useAgora";
import { useElapsedTime } from "@hooks/useElapsedTime";
import { useTema } from "@hooks/useTema";
import { formatServices } from "@lib/queueCard";
import { formatarReais } from "@lib/dinheiro";
import { chaveDoCronometro, etapaAberta, etapaDaTrilha, minutosQueFaltam, minutosDaTrilha, parteQueAgiu } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

const NOMES = ["Aplicação", "Agindo", "Acabamento"];
const BOLA = 54;

function Etapa({ i, atual, parte, minutos, demao }: { i: number; atual: number; parte: number; minutos: number | null | undefined; demao: number }) {
  const feita = i < atual;
  const agora = i === atual;
  const proxima = i === atual + 1;
  const cor = agora || proxima ? "text-vupth-textPrimary" : "text-vupth-textSecondary";
  return (
    <View className="flex-1 items-center" testID={`trilha-etapa-${i + 1}`}>
      {i > 0 && (
        <View
          className="absolute rounded-full bg-vupth-border overflow-hidden"
          style={{ top: BOLA / 2 - 3, height: 6, left: "-50%", right: "50%", marginHorizontal: BOLA / 2 + 1 }}
        >
          <View className="h-full bg-vupth-green" style={{ width: `${feita || agora ? 100 : proxima ? parte * 100 : 0}%` }} />
        </View>
      )}
      <View
        className={`items-center justify-center rounded-full ${feita ? "bg-vupth-green" : ""} ${
          proxima ? "border-[3px] border-dashed border-vupth-textPrimary" : ""
        }`}
        style={{ width: BOLA, height: BOLA }}
      >
        {!feita && !proxima && <Anel tamanho={BOLA} traco={6} parte={agora ? parte : 0} />}
        <Text
          maxFontSizeMultiplier={1.2}
          className={`font-heading text-base ${feita ? "text-vupth-onGreen" : "text-vupth-textPrimary"}`}
        >
          {feita ? "✓" : i + 1}
        </Text>
      </View>
      <Text className={`text-xs text-center mt-2 ${agora ? "font-heading" : "font-body"} ${cor}`}>
        {NOMES[i]}
        {i === 0 && demao > 1 ? ` · ${demao}ª demão` : ""}
      </Text>
      {(agora || minutos != null) && (
        <Text className="font-body text-xs text-center text-vupth-textSecondary">{agora ? "agora" : `${minutos} min`}</Text>
      )}
    </View>
  );
}

/** O cartão do atendimento com tempo agindo: a trilha das etapas e um "Iniciar" para a próxima (DEC-564 a 567). */
export function TrilhaDoAtendimento({
  a,
  recolhido,
  aoRecolher,
  aoIniciar,
  aoFinalizar,
  aoPausar,
  aoAlterarTempo,
  aoMenu,
}: {
  a: AttendanceInQueue;
  recolhido: boolean;
  aoRecolher: (recolhido: boolean) => void;
  /** Começa a próxima etapa; sem ela (chave desligada), o cartão só finaliza. */
  aoIniciar?: () => void;
  aoFinalizar: () => void;
  /** Aplicando, pausa ou retoma; agindo, é a segunda demão. Na revisão e no acabamento não há (DEC-542). */
  aoPausar?: () => void;
  aoAlterarTempo?: () => void;
  /** O menu do cartão: Finalizar e Remover (DEC-554). */
  aoMenu?: () => void;
}) {
  const { cores } = useTema();
  const atual = etapaDaTrilha(a);
  const minutos = minutosDaTrilha(a);
  // Etapa feita mostra quanto levou, nao o que o cadastro previa.
  const levou = [a.processing?.application_spent_minutes, a.processing?.processing_spent_minutes];
  const pausado = a.status === "PAUSED";
  const agindo = atual === 1;
  // A revisão e o acabamento contam do zero: o início e a pausa do servidor são do atendimento inteiro.
  const doZero = !!etapaAberta(a);
  const { elapsed } = useElapsedTime(
    agindo ? null : chaveDoCronometro(a),
    doZero ? null : (a.startTime ?? null),
    pausado,
    doZero ? null : (a.pausedTimeMinutes ?? null)
  );
  const agora = useAgora();

  const segundos = (minutos[atual] ?? 0) * 60;
  const faltam = Math.max(0, (agindo ? minutosQueFaltam(a.processing?.ends_at, agora) : Math.ceil((segundos - elapsed) / 60)) ?? 0);
  const parte = agindo ? parteQueAgiu(a.processing, agora) : segundos > 0 ? Math.min(1, elapsed / segundos) : 0;
  const temProxima = atual + 1 < minutos.length && !!aoIniciar;
  const Seta = recolhido ? ChevronDown : ChevronUp;
  const tempo = (
    <Text testID="trilha-falta" className={`font-display text-4xl text-vupth-textPrimary text-center ${aoAlterarTempo ? "underline" : ""}`}>
      {faltam} min
    </Text>
  );

  return (
    <Pressable
      testID="trilha"
      onPress={() => (recolhido ? aoRecolher(false) : aoMenu?.())}
      onLongPress={aoMenu}
      accessibilityRole="button"
      accessibilityLabel={recolhido ? `Abrir as etapas de ${a.clientName}` : `Opções de ${a.clientName}`}
      // O toque aqui dentro não chega à fila, que recolhe o cartão (DEC-567).
      onTouchEnd={(e) => e.stopPropagation()}
      className="bg-vupth-surface p-4 rounded-card mt-4 mb-3"
    >
      <Pressable
        testID="trilha-seta"
        onPress={() => aoRecolher(!recolhido)}
        accessibilityRole="button"
        accessibilityState={{ expanded: !recolhido }}
        accessibilityLabel={recolhido ? "Mostrar as etapas" : "Recolher as etapas"}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <Avatar nome={a.clientName} uri={a.client_photo_url} tamanho={48} testID="foto-do-cliente-da-vez" />
        <View className="flex-1">
          <Text className="font-display text-f22 text-vupth-textPrimary">{a.clientName}</Text>
          <Text className="font-body text-xs text-vupth-textSecondary">
            {formatServices(a.services ?? [])} · {formatarReais(a.totalValue ?? 0)}
          </Text>
          {(recolhido || pausado) && (
            <Text testID="trilha-resumo" className="font-body text-xs text-vupth-textSecondary">
              ● {pausado ? "Pausado" : NOMES[atual]} · {faltam} min
            </Text>
          )}
        </View>
        <View className="w-9 h-9 rounded-full bg-vupth-green items-center justify-center">
          <Seta size={20} color={cores.onGreen} />
        </View>
      </Pressable>

      {!recolhido && (
        <>
          <View className="flex-row mt-5">
            {minutos.map((m, i) => (
              <Etapa key={i} i={i} atual={atual} parte={parte} minutos={i < atual ? levou[i] : m} demao={(a.processing?.review_count ?? 0) + 1} />
            ))}
          </View>
          <View className="items-center mt-3">
            {aoAlterarTempo ? (
              <Pressable
                testID="trilha-tempo"
                onPress={aoAlterarTempo}
                accessibilityRole="button"
                accessibilityLabel={`Faltam ${faltam} min. Alterar o tempo de ${a.clientName}`}
                className="min-h-12 justify-center px-4 active:opacity-70"
              >
                {tempo}
              </Pressable>
            ) : (
              tempo
            )}
          </View>
        </>
      )}

      <NwButton
        title={temProxima ? "Iniciar" : "Finalizar"}
        testID={temProxima ? "trilha-iniciar" : "trilha-finalizar"}
        onPress={temProxima ? aoIniciar : aoFinalizar}
        className="mt-4"
      />
      {agindo ? (
        <View className="flex-row gap-2.5 mt-2.5">
          {temProxima && (
            <NwButton title="Finalizar" testID="trilha-finalizar" variant="vupthOutline" onPress={aoFinalizar} className="flex-1 h-11" />
          )}
          <NwButton title="Pausar" testID="trilha-pausar" variant="vupthOutline" onPress={aoPausar} className="flex-1 h-11" />
        </View>
      ) : (
        aoPausar && (
          <NwButton title={pausado ? "Retomar" : "Pausar"} testID="trilha-pausar" variant="vupthGhost" onPress={aoPausar} className="mt-1" />
        )
      )}
    </Pressable>
  );
}
