import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { NwButton } from "@components/nw/Button";
import { formatarReais } from "@lib/dinheiro";
import { escolherOpcao } from "@lib/confirmar";
import {
  CHAVE_SALDO,
  ORIGENS,
  PERIODOS,
  buscarExtrato,
  buscarSaldo,
  pendentesPorDirecao,
  textoDaLinha,
  textoDoPendente,
  valorComSinal,
  type Direcao,
  type Origem,
  type Periodo,
} from "@lib/saldo";

type Aba = "saldo" | "pendentes";

/**
 * saldo-em-duas-abas (DEC-399; mockup do saldo aprovado em 17/12). Aba Saldo: o total do periodo
 * na origem escolhida e o extrato. Aba Pendentes: a receber e a pagar de hoje (nao segue o periodo).
 * Cores so do tema: entrada em textPrimary, saida em danger.
 */
export function SaldoDoProfissional({ escolher = escolherOpcao }: { escolher?: typeof escolherOpcao }) {
  const [aba, setAba] = useState<Aba>("saldo");
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [origem, setOrigem] = useState<Origem | null>(null);

  const saldo = useQuery({
    queryKey: [CHAVE_SALDO, "balance", periodo, origem],
    queryFn: () => buscarSaldo(periodo, origem),
    retry: false,
  });
  const extrato = useInfiniteQuery({
    queryKey: [CHAVE_SALDO, "statement", periodo, origem],
    queryFn: ({ pageParam }) => buscarExtrato(periodo, origem, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => {
      const lidas = todas.reduce((n, p) => n + p.items.length, 0);
      return lidas < ultima.total && ultima.items.length > 0 ? ultima.page + 1 : undefined;
    },
    enabled: aba === "saldo",
    retry: false,
  });

  const pendentes = saldo.data?.pending ?? [];
  const nPendentes = saldo.data?.pending_count ?? pendentes.length;
  const rotuloDoPeriodo = PERIODOS.find((p) => p.valor === periodo)?.texto ?? "";
  const linhas = extrato.data?.pages.flatMap((p) => p.items) ?? [];

  const trocarPeriodo = async () => {
    const escolhido = await escolher({
      titulo: "Período",
      mensagem: "Escolha o período do saldo.",
      opcoes: PERIODOS.map((p) => ({ texto: p.texto, valor: p.valor })),
    });
    if (escolhido) setPeriodo(escolhido);
  };

  return (
    <View testID="saldo-do-profissional">
      <View testID="saldo-abas" className="flex-row bg-vupth-surface rounded-full p-1 gap-0.5 mt-4">
        {(
          [
            ["saldo", "Saldo"],
            ["pendentes", nPendentes > 0 ? `Pendentes (${nPendentes})` : "Pendentes"],
          ] as [Aba, string][]
        ).map(([chave, rotulo]) => {
          const ativa = aba === chave;
          return (
            <Pressable
              key={chave}
              testID={`saldo-aba-${chave}`}
              onPress={() => setAba(chave)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativa }}
              className={`flex-1 items-center py-2 rounded-full active:opacity-70 ${ativa ? "bg-vupth-selecionado" : ""}`}
            >
              <Text className={`font-heading text-xs ${ativa ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}>
                {rotulo}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {saldo.isError && (
        <Text testID="saldo-erro" className="font-body text-sm text-vupth-textSecondary mt-6">
          Não foi possível carregar o saldo. Tente de novo em instantes.
        </Text>
      )}

      {aba === "saldo" && !saldo.isError && (
        <View className="mt-5">
          <Pressable testID="saldo-periodo" onPress={trocarPeriodo} accessibilityRole="button" className="self-start active:opacity-70">
            <Text className="font-body text-sm text-vupth-textSecondary">{`${rotuloDoPeriodo} ⌄`}</Text>
          </Pressable>
          <Text testID="saldo-total" className="font-display text-xxl text-vupth-textPrimary mt-1">
            {saldo.data ? formatarReais(saldo.data.balance) : "—"}
          </Text>
          <View className="flex-row gap-2 mt-3">
            {ORIGENS.map((o) => {
              const ativa = origem === o.valor;
              return (
                <Pressable
                  key={o.texto}
                  testID={`saldo-origem-${o.valor ?? "TUDO"}`}
                  onPress={() => setOrigem(o.valor)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativa }}
                  className={`py-2 px-4 rounded-full active:opacity-70 ${ativa ? "bg-vupth-selecionado" : "bg-vupth-surface"}`}
                >
                  <Text className={`font-body text-sm ${ativa ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}>{o.texto}</Text>
                </Pressable>
              );
            })}
          </View>
          <View className="mt-4">
            {linhas.map((l, i) => {
              const { titulo, detalhe } = textoDaLinha(l);
              return <Linha key={`${l.type}-${l.attendance_id ?? ""}-${l.date}-${i}`} testID={`saldo-linha-${i}`} titulo={titulo} detalhe={detalhe} direcao={l.direction} valor={l.amount} />;
            })}
            {extrato.isSuccess && linhas.length === 0 && (
              <Text testID="saldo-vazio" className="font-body text-sm text-vupth-textSecondary">
                Nada entrou nem saiu neste período.
              </Text>
            )}
            {extrato.hasNextPage && (
              <View className="mt-3">
                <NwButton
                  title="Ver mais"
                  variant="vupthSecondary"
                  onPress={() => extrato.fetchNextPage()}
                  isLoading={extrato.isFetchingNextPage}
                  testID="saldo-ver-mais"
                />
              </View>
            )}
          </View>
        </View>
      )}

      {aba === "pendentes" && saldo.data && (
        <Pendentes aReceber={saldo.data.to_receive} aPagar={saldo.data.to_pay} pendentes={pendentes} />
      )}
    </View>
  );
}

function Pendentes({ aReceber, aPagar, pendentes }: { aReceber: number; aPagar: number; pendentes: Parameters<typeof pendentesPorDirecao>[0] }) {
  const grupos = pendentesPorDirecao(pendentes);
  if (pendentes.length === 0 && aReceber === 0 && aPagar === 0) {
    return (
      <Text testID="pendentes-vazio" className="font-body text-sm text-vupth-textSecondary mt-6">
        Nada a receber nem a pagar.
      </Text>
    );
  }
  return (
    <View className="mt-5">
      {(
        [
          ["a-receber", "A receber", aReceber, grupos.aReceber],
          ["a-pagar", "A pagar", aPagar, grupos.aPagar],
        ] as const
      ).map(([chave, rotulo, total, itens]) =>
        total === 0 && itens.length === 0 ? null : (
          <View key={chave} testID={`pendentes-${chave}`} className="mb-5">
            <Text className="font-body text-sm text-vupth-textSecondary">{rotulo}</Text>
            <Text testID={`pendentes-${chave}-total`} className="font-display text-xxl text-vupth-textPrimary mt-1">
              {formatarReais(total)}
            </Text>
            <View className="mt-2">
              {itens.map((p, i) => {
                const { titulo, detalhe } = textoDoPendente(p);
                return <Linha key={`${p.type}-${p.attendance_id ?? ""}-${i}`} testID={`pendentes-${chave}-${i}`} titulo={titulo} detalhe={detalhe} direcao={p.direction} valor={p.amount} />;
              })}
            </View>
          </View>
        )
      )}
    </View>
  );
}

function Linha({ titulo, detalhe, direcao, valor, testID }: { titulo: string; detalhe: string; direcao: Direcao; valor: number; testID: string }) {
  return (
    <View testID={testID} className="flex-row items-center justify-between py-3 border-b border-vupth-border">
      <View className="flex-1 pr-3">
        <Text className="font-body text-base text-vupth-textPrimary" numberOfLines={1}>
          {titulo}
        </Text>
        {!!detalhe && <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{detalhe}</Text>}
      </View>
      <Text className={`font-heading text-base ${direcao === "OUT" ? "text-vupth-danger" : "text-vupth-textPrimary"}`}>
        {valorComSinal(direcao, valor)}
      </Text>
    </View>
  );
}
