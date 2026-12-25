import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { ModalBase } from "@components/ModalBase";
import { NwButton } from "@components/nw/Button";
import { Titulo } from "@components/Titulo";
import { useElapsedTime } from "@hooks/useElapsedTime";
import { useTema } from "@hooks/useTema";
import { formatServices } from "@lib/queueCard";
import { formatarReais } from "@lib/dinheiro";
import { minutosQueFaltam, parteQueAgiu, textoDasRevisoes, textoDoTempo } from "@lib/deixarAgindo";
import type { AttendanceInQueue } from "@lib/types";

const ATUALIZA_A_CADA = 5_000;
const ANEL = 58;
const TRACO = 5;
const RAIO = (ANEL - TRACO) / 2;
const VOLTA = 2 * Math.PI * RAIO;

function useAgora() {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), ATUALIZA_A_CADA);
    return () => clearInterval(t);
  }, []);
  return agora;
}

function Cadeira({
  a,
  dentro,
  parte,
  aberta,
  descricao,
  testID,
  onPress,
}: {
  a: AttendanceInQueue;
  dentro: string;
  /** De 0 a 1: quanto do anel está cheio. */
  parte: number;
  aberta: boolean;
  descricao: string;
  testID: string;
  onPress: () => void;
}) {
  const { cores } = useTema();
  const aro = { cx: ANEL / 2, cy: ANEL / 2, r: RAIO, strokeWidth: TRACO, fill: "none" };
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${a.clientName}, ${descricao}`}
      accessibilityState={{ selected: aberta }}
      onPress={onPress}
      className="items-center gap-1 active:opacity-70"
      style={{ width: ANEL + 14 }}
    >
      <View className="items-center justify-center" style={{ width: ANEL, height: ANEL }}>
        <Svg width={ANEL} height={ANEL} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Circle {...aro} stroke={cores.border} />
          <Circle {...aro} stroke={cores.green} strokeDasharray={[VOLTA * parte, VOLTA]} />
        </Svg>
        <Text maxFontSizeMultiplier={1.2} className="font-mono text-sm text-vupth-textPrimary">
          {dentro}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        className={`font-heading text-xs text-vupth-textPrimary ${aberta ? "underline" : ""}`}
      >
        {a.clientName}
      </Text>
    </Pressable>
  );
}

/** As cadeiras (DEC-553): quem está em atendimento e quem está agindo, o menor tempo primeiro. */
export function Cadeiras({
  atual,
  lista,
  aberto,
  aoVer,
  aoCompletar,
}: {
  atual: AttendanceInQueue | null;
  lista: AttendanceInQueue[];
  /** O id de quem está com o cartão aberto; null = o atendimento. */
  aberto: string | null;
  aoVer: (id: string | null) => void;
  /** O tempo chegou a zero com a tela aberta: só um lembrete. */
  aoCompletar: (a: AttendanceInQueue) => void;
}) {
  const agora = useAgora();
  // Só avisa quem passou de "faltam" para "completo" aqui; quem já chegou completo não avisa.
  const faltavam = useRef(new Map<string, number>());
  useEffect(() => {
    const novo = new Map<string, number>();
    for (const a of lista) {
      const faltam = minutosQueFaltam(a.processing?.ends_at, agora);
      if (faltam == null) continue;
      novo.set(a.id, faltam);
      if (faltam <= 0 && (faltavam.current.get(a.id) ?? 0) > 0) aoCompletar(a);
    }
    faltavam.current = novo;
  }, [lista, agora, aoCompletar]);

  if (lista.length === 0) return null;
  return (
    <View className="mt-4" testID="agindo">
      <Titulo nivel={2}>{`Agindo (${lista.length})`}</Titulo>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2 mb-3">
        {atual && (
          <Cadeira
            a={atual}
            dentro="●"
            parte={1}
            aberta={aberto === null}
            descricao="em atendimento"
            testID="cadeira-atual"
            onPress={() => aoVer(null)}
          />
        )}
        {lista.map((a) => {
          const faltam = minutosQueFaltam(a.processing?.ends_at, agora);
          return (
            <Cadeira
              key={a.id}
              a={a}
              dentro={faltam == null ? "" : faltam > 0 ? `${faltam}’` : "✓"}
              parte={parteQueAgiu(a.processing, agora)}
              aberta={aberto === a.id}
              descricao={textoDoTempo(faltam)}
              testID={`cadeira-${a.id}`}
              onPress={() => aoVer(a.id)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

/** O cartão de quem está agindo: o tempo se toca para alterar (DEC-548). */
export function CartaoDeQuemAge({
  a,
  aoAlterarTempo,
  aoFinalizar,
  aoPausar,
}: {
  a: AttendanceInQueue;
  aoAlterarTempo: () => void;
  aoFinalizar: () => void;
  /** A segunda demão: o cliente volta ao atendimento. */
  aoPausar: () => void;
}) {
  const agora = useAgora();
  const tempo = textoDoTempo(minutosQueFaltam(a.processing?.ends_at, agora));
  return (
    <View testID={`agindo-${a.id}`} className="bg-vupth-greenTint p-4 rounded-card mb-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="font-body text-sm text-vupth-onGreenTint">Agindo</Text>
        <Pressable
          testID="agindo-tempo"
          accessibilityRole="button"
          accessibilityLabel={`${tempo}. Alterar o tempo de ${a.clientName}`}
          onPress={aoAlterarTempo}
          className="min-h-12 justify-center pl-4 active:opacity-70"
        >
          <Text className="font-mono text-sm text-vupth-onGreenTint underline">{tempo}</Text>
        </Pressable>
      </View>
      <Text className="font-heading text-f22 text-vupth-onGreenTint">{a.clientName}</Text>
      <Text className="font-body text-xs text-vupth-onGreenTint mt-1">
        {formatServices(a.services ?? [])} · {formatarReais(a.totalValue ?? 0)}
        {textoDasRevisoes(a.processing?.review_count)}
      </Text>
      <View className="flex-row gap-2.5 mt-3">
        <NwButton
          title="Finalizar"
          testID="agindo-finalizar"
          variant="vupthOutline"
          onPress={aoFinalizar}
          className="flex-1 h-11"
        />
        <NwButton
          title="Pausar"
          testID="agindo-pausar"
          variant="vupthOutline"
          onPress={aoPausar}
          className="flex-1 h-11"
        />
      </View>
    </View>
  );
}

/** Serviço com acabamento (DEC-555): ou ele começa agora, ou o serviço já acabou. */
export function FinalizarModal({
  a,
  aoComecar,
  aoTerminar,
  aoFechar,
}: {
  a: AttendanceInQueue;
  aoComecar: () => void;
  aoTerminar: () => void;
  aoFechar: () => void;
}) {
  return (
    <ModalBase
      visible
      aoFechar={aoFechar}
      titulo={`Finalizar ${a.clientName}`}
      testID="modal-finalizar"
      rodape={
        <>
          <NwButton title="Começar o acabamento" testID="finalizar-comecar" onPress={aoComecar} />
          <NwButton title="Já terminei" testID="finalizar-ja-terminei" variant="vupthOutline" onPress={aoTerminar} />
          <NwButton title="Cancelar" variant="vupthGhost" onPress={aoFechar} />
        </>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">
        O acabamento leva cerca de {a.processing?.finishing_minutes} min (lavar, secar).
      </Text>
    </ModalBase>
  );
}

/** Quem estava em atendimento quando a revisão ou o acabamento começou: o tempo dele fica parado. */
export function PausadoAoLado({
  atendimento,
  durante,
  voltaSozinho,
}: {
  atendimento: AttendanceInQueue;
  durante: "revisão" | "acabamento";
  voltaSozinho: boolean;
}) {
  const { formatted } = useElapsedTime(atendimento.id, null, true, null);
  return (
    <View testID="pausado-ao-lado" className="bg-vupth-surface p-4 rounded-card mb-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 font-heading text-vupth-textPrimary">{atendimento.clientName}</Text>
        <Text className="font-mono text-sm text-vupth-textPrimary">{formatted}</Text>
      </View>
      <Text className="font-body text-xs text-vupth-textSecondary mt-1">
        {formatServices(atendimento.services ?? [])} ·{" "}
        {voltaSozinho ? `pausado durante ${durante === "revisão" ? "a" : "o"} ${durante}, volta sozinho` : "pausado"}
      </Text>
    </View>
  );
}
