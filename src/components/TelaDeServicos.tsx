import { useState } from "react";
import { View, Text, ScrollView, RefreshControl } from "react-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ScreenHeader } from "@components/ScreenHeader";
import { SkeletonList } from "@components/Skeleton";
import { NwButton } from "@components/nw/Button";
import { AbasDoDinheiro, ResumoDoDinheiro } from "@components/ResumoDoDinheiro";
import { SeletorDePeriodo } from "@components/SeletorDePeriodo";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { formatarReais } from "@lib/dinheiro";
import {
  CHAVE_SALDO,
  buscarExtrato,
  buscarSaldo,
  servicosAReceber,
  textoDaLinha,
  textoDoPendente,
  valorComSinal,
  type Direcao,
} from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";

const ABAS = [
  ["a-receber", "A receber"],
  ["recebidos", "Recebidos"],
] as const;

/** DEC-477: o detalhe da linha Serviços de Relatorios: ja recebido, a receber e as duas listas. */
export function TelaDeServicos({ onVoltar }: { onVoltar: () => void }) {
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>("recebidos");
  const [atualizando, setAtualizando] = useState(false);
  const periodo = useReceitaStore((s) => s.periodo);
  const hoje = useHojeDaLoja("profissional");
  // A mesma chave do cartao de Relatorios: a linha e o detalhe nunca mostram valores diferentes.
  const saldo = useQuery({
    queryKey: [CHAVE_SALDO, "balance", periodo, null],
    queryFn: () => buscarSaldo(periodo, null, hoje()),
    staleTime: 60_000,
    retry: false,
  });
  const extrato = useInfiniteQuery({
    queryKey: [CHAVE_SALDO, "statement", periodo, "SERVICE"],
    queryFn: ({ pageParam }) => buscarExtrato(periodo, "SERVICE", pageParam, hoje()),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => {
      const lidas = todas.reduce((n, p) => n + p.items.length, 0);
      return lidas < ultima.total && ultima.items.length > 0 ? ultima.page + 1 : undefined;
    },
    retry: false,
  });
  const recebidos = extrato.data?.pages.flatMap((p) => p.items) ?? [];
  const pendentes = servicosAReceber(saldo.data?.pending ?? []);

  const atualizar = async () => {
    setAtualizando(true);
    await Promise.all([saldo.refetch(), extrato.refetch()]);
    setAtualizando(false);
  };

  return (
    <ScrollView
      className="flex-1 bg-vupth-background"
      contentContainerStyle={{ flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} />}
    >
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Serviços" onBack={onVoltar} />
        <SeletorDePeriodo />
        {!saldo.data && !saldo.isError && <SkeletonList count={3} />}
        {!saldo.data && saldo.isError && <Aviso testID="servicos-erro" texto="Não foi possível carregar os serviços. Puxe a tela para tentar de novo." />}
        {saldo.data && (
          <>
            <ResumoDoDinheiro prefixo="servicos" recebido={saldo.data.services} aReceber={saldo.data.services_to_receive ?? pendentes.total} total={saldo.data.services_total ?? undefined} />
            <AbasDoDinheiro prefixo="servicos" abas={ABAS} ativa={aba} onMudar={setAba} />
            {aba === "a-receber" && (
              <>
                {pendentes.itens.length === 0 && <Aviso testID="servicos-vazio" texto="Nada a receber." />}
                {pendentes.itens.map((p, i) => (
                  <Linha key={`${p.attendance_id ?? ""}-${i}`} {...textoDoPendente(p)} direcao="IN" valor={p.amount} testID={`servicos-pendente-${i}`} />
                ))}
              </>
            )}
            {aba === "recebidos" && (
              <>
                {extrato.isError && <Aviso testID="servicos-extrato-erro" texto="Não foi possível carregar a lista. Puxe a tela para tentar de novo." />}
                {extrato.isSuccess && recebidos.length === 0 && <Aviso testID="servicos-vazio" texto="Nenhum serviço recebido neste período." />}
                {recebidos.map((l, i) => (
                  <Linha key={`${l.type}-${l.attendance_id ?? ""}-${i}`} {...textoDaLinha(l)} direcao={l.direction} valor={l.amount} testID={`servicos-linha-${i}`} />
                ))}
                {extrato.hasNextPage && (
                  <View className="mt-3">
                    <NwButton
                      title="Ver mais"
                      variant="vupthSecondary"
                      onPress={() => extrato.fetchNextPage()}
                      isLoading={extrato.isFetchingNextPage}
                      testID="servicos-ver-mais"
                    />
                  </View>
                )}
              </>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Aviso({ texto, testID }: { texto: string; testID: string }) {
  return (
    <Text testID={testID} className="font-body text-sm text-vupth-textSecondary mt-4">
      {texto}
    </Text>
  );
}

/** So a saida (estorno, abatimento) leva sinal: a lista e do que foi recebido. */
function Linha({ titulo, detalhe, direcao, valor, testID }: { titulo: string; detalhe: string; direcao: Direcao; valor: number; testID: string }) {
  return (
    <View testID={testID} className="flex-row items-center justify-between gap-3 py-3 border-b border-vupth-border">
      <View className="flex-1">
        <Text className="font-body text-sm text-vupth-textPrimary">{titulo}</Text>
        {!!detalhe && <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{detalhe}</Text>}
      </View>
      <Text className={`font-mono text-sm ${direcao === "OUT" ? "text-vupth-danger" : "text-vupth-textPrimary"}`}>
        {direcao === "OUT" ? valorComSinal("OUT", valor) : formatarReais(valor)}
      </Text>
    </View>
  );
}
