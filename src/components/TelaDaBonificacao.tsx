import { useState } from "react";
import { View, Text, Pressable, ScrollView, RefreshControl } from "react-native";
import { ScreenHeader } from "@components/ScreenHeader";
import { SkeletonList } from "@components/Skeleton";
import { AbasDoDinheiro, ResumoDoDinheiro } from "@components/ResumoDoDinheiro";
import { SeletorDePeriodo } from "@components/SeletorDePeriodo";
import { formatarReais } from "@lib/dinheiro";
import { diaEMes, type Periodo } from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";
import { useBonificacao } from "@hooks/useBonificacao";
import { useLimparAoSair } from "@hooks/useLimparAoSair";
import {
  estadoAberto,
  estadoPago,
  pagoNoPeriodo,
  quandoChega,
  recebidoNoPeriodo,
  type CampanhaDaBonificacao,
} from "@lib/minhaBonificacao";

type Aba = "abertas" | "pagas";
const ABAS = [
  ["abertas", "Abertas"],
  ["pagas", "Pagas"],
] as const;

/**
 * tela-de-bonificacao (DEC-472, mockup-bonificacao): o Total de todas as campanhas no topo (nao muda
 * com a aba; o ja recebido segue o periodo, DEC-478), os cartoes em Abertas e Pagas e o detalhe ao tocar. A mesma tela para o profissional e
 * para o dono: cada um ve o que a campanha paga a ele.
 */
export function TelaDaBonificacao({ onVoltar }: { onVoltar: () => void }) {
  const { data, isError, refetch } = useBonificacao();
  const periodo = useReceitaStore((s) => s.periodo);
  const [aba, setAba] = useState<Aba>("abertas");
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  const campanha = data?.campanhas.find((c) => c.id === abertaId);

  // A tela e uma aba oculta e continua montada: quem sai pelo rodape volta para a lista.
  useLimparAoSair(() => setAbertaId(null));

  const atualizar = async () => {
    setAtualizando(true);
    await refetch();
    setAtualizando(false);
  };

  return (
    <ScrollView
      // Trocar de lista para detalhe comeca do topo, como no mockup.
      key={campanha?.id ?? "lista"}
      className="flex-1 bg-vupth-background"
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Bonificação" onBack={campanha ? () => setAbertaId(null) : onVoltar} />
        {!campanha && <SeletorDePeriodo />}
        {!data && !isError && <SkeletonList count={3} />}
        {!data && isError && (
          <Text testID="bonificacao-erro" className="font-body text-sm text-vupth-textSecondary mt-6">
            Não foi possível carregar a bonificação. Puxe a tela para tentar de novo.
          </Text>
        )}
        {data && campanha && <Detalhe c={campanha} />}
        {data && !campanha && (
          <>
            <ResumoDoDinheiro prefixo="bonificacao" recebido={recebidoNoPeriodo(data, periodo)} aReceber={data.aReceber} total={data.total} />
            <AbasDoDinheiro prefixo="bonificacao" abas={ABAS} ativa={aba} onMudar={setAba} />
            <Cartoes aba={aba} periodo={periodo} campanhas={data.campanhas} onAbrir={setAbertaId} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Cartoes({
  aba,
  periodo,
  campanhas,
  onAbrir,
}: {
  aba: Aba;
  periodo: Periodo;
  campanhas: CampanhaDaBonificacao[];
  onAbrir: (id: string) => void;
}) {
  const valorDe = (c: CampanhaDaBonificacao) => (aba === "abertas" ? c.aberto : pagoNoPeriodo(c, periodo));
  const visiveis = campanhas.filter((c) => valorDe(c) > 0);
  if (visiveis.length === 0) {
    return (
      <Text testID="bonificacao-vazia" className="font-body text-sm text-vupth-textSecondary mt-4">
        {aba === "abertas" ? "Nenhuma bonificação aberta." : "Nenhuma bonificação paga neste período."}
      </Text>
    );
  }
  return (
    <>
      {visiveis.map((c, i) => {
        const valor = formatarReais(valorDe(c));
        const estado = aba === "abertas" ? estadoAberto(c) : estadoPago(c);
        return (
          <Pressable
            key={c.id}
            testID={`bonificacao-cartao-${i}`}
            onPress={() => onAbrir(c.id)}
            accessibilityRole="button"
            accessibilityLabel={`${c.nome}, ${valor}, ${estado}. Abrir`}
            className="bg-vupth-surface rounded-card p-4 mt-3 active:opacity-70"
          >
            <View className="flex-row justify-between gap-3">
              <Text className="flex-1 font-heading text-sm text-vupth-textPrimary">{c.nome}</Text>
              <Text className="font-mono text-sm text-vupth-textPrimary">{valor}</Text>
            </View>
            <View className="flex-row justify-between gap-3 mt-1">
              <Text className="flex-1 font-body text-xs text-vupth-textSecondary">{estado}</Text>
              <Text className="font-body text-xs text-vupth-textSecondary">›</Text>
            </View>
          </Pressable>
        );
      })}
    </>
  );
}

function Detalhe({ c }: { c: CampanhaDaBonificacao }) {
  return (
    <View testID="bonificacao-detalhe">
      <View className="items-center bg-vupth-greenTint rounded-card py-6 px-3 mt-2">
        <Text className="font-body text-xs text-vupth-onGreenTint text-center">{c.nome}</Text>
        <Text testID="bonificacao-detalhe-valor" className="font-mono text-xxxl text-vupth-onGreenTint my-1">
          {formatarReais(c.aberto > 0 ? c.aberto : c.pago)}
        </Text>
        <Text testID="bonificacao-detalhe-quando" className="font-heading text-sm text-vupth-onGreenTint">
          {quandoChega(c)}
        </Text>
      </View>
      {c.periodo && <Linha rotulo="Período" valor={c.periodo} />}
      <Linha rotulo="Total nesta campanha" valor={formatarReais(c.total ?? c.aberto + c.pago)} dinheiro />
      <Text className="font-heading text-sm text-vupth-textPrimary mt-4">Pagamentos</Text>
      {c.pagamentos.length === 0 && (
        <Text className="font-body text-xs text-vupth-textSecondary mt-2">Nenhum pagamento ainda.</Text>
      )}
      {c.pagamentos.map((p) => (
        <Linha key={p.dia} rotulo={p.dia ? `${diaEMes(p.dia)} · paga` : "Paga"} valor={formatarReais(p.valor)} dinheiro />
      ))}
    </View>
  );
}

function Linha({ rotulo, valor, dinheiro = false }: { rotulo: string; valor: string; dinheiro?: boolean }) {
  return (
    <View className="flex-row justify-between gap-3 py-3 border-b border-vupth-border">
      <Text className="font-body text-sm text-vupth-textSecondary">{rotulo}</Text>
      <Text className={`flex-1 text-right text-sm text-vupth-textPrimary ${dinheiro ? "font-mono" : "font-body"}`}>{valor}</Text>
    </View>
  );
}
