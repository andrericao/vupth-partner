import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { NwButton } from "@components/nw/Button";
import { DividasDoBalanco } from "@components/DividasDoBalanco";
import { formatarReais } from "@lib/dinheiro";
import { escolherOpcao } from "@lib/confirmar";
import { abrirDialogo } from "@store/dialogo.store";
import {
  CHAVE_SALDO,
  ORIGENS,
  PERIODOS,
  buscarExtrato,
  buscarSaldo,
  detalheDaLinha,
  textoDaLinha,
  textoDoPendente,
  valorComSinal,
  type Direcao,
  type LinhaDoExtrato,
  type Origem,
  type Pendente,
  type Periodo,
} from "@lib/saldo";

export type AbaDoSaldo = "saldo" | "balanco";

/**
 * saldo-em-duas-abas (DEC-399 e 410; mockup aprovado em 18/12). Aba Saldo: o total na origem
 * escolhida e o extrato (o detalhe abre ao tocar). Aba Balanco: a receber, a pagar, o liquido e o
 * fluxo em aberto de hoje (nao segue o periodo). O "i" avisa que o valor e calculado pelo app.
 * Cores so do tema: entrada em textPrimary, saida em danger.
 */
export function SaldoDoProfissional({
  escolher = escolherOpcao,
  abrir = abrirDialogo,
  onAba,
}: {
  escolher?: typeof escolherOpcao;
  abrir?: typeof abrirDialogo;
  onAba?: (aba: AbaDoSaldo) => void;
}) {
  const [aba, setAba] = useState<AbaDoSaldo>("saldo");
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

  const abrirLinha = (l: LinhaDoExtrato) => {
    const d = detalheDaLinha(l);
    return d ? () => void abrir({ ...d, botoes: [{ texto: "Fechar" }] }) : undefined;
  };

  return (
    <View testID="saldo-do-profissional">
      <View testID="saldo-abas" className="flex-row bg-vupth-surface rounded-full p-1 gap-0.5 mt-4">
        {(
          [
            ["saldo", "Saldo"],
            ["balanco", "Balanço"],
          ] as [AbaDoSaldo, string][]
        ).map(([chave, rotulo]) => {
          const ativa = aba === chave;
          return (
            <Pressable
              key={chave}
              testID={`saldo-aba-${chave}`}
              onPress={() => {
                setAba(chave);
                onAba?.(chave);
              }}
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
          <View className="mt-3">
            <RotuloComInfo rotulo="Recebido" testID="saldo-info" />
          </View>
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
            <Text className="font-body text-xs text-vupth-textSecondary">Extrato · toque para o detalhe</Text>
            {linhas.map((l, i) => {
              const { titulo, detalhe } = textoDaLinha(l);
              return <Linha key={`${l.type}-${l.attendance_id ?? ""}-${l.date}-${i}`} testID={`saldo-linha-${i}`} titulo={titulo} detalhe={detalhe} direcao={l.direction} valor={l.amount} onPress={abrirLinha(l)} />;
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

      {aba === "balanco" && saldo.data && (
        <Balanco aReceber={saldo.data.to_receive} aPagar={saldo.data.to_pay} pendentes={saldo.data.pending} />
      )}
      {aba === "balanco" && <DividasDoBalanco abrir={abrir} />}
    </View>
  );
}

/** O rotulo com o "i": ao tocar, diz que o valor e calculado pelo app (DEC-410). */
function RotuloComInfo({ rotulo, testID }: { rotulo: string; testID: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View>
      <Pressable
        testID={testID}
        onPress={() => setAberto((a) => !a)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        accessibilityLabel={`${rotulo}: como o valor é calculado`}
        className="self-start flex-row items-center gap-1.5 active:opacity-70"
      >
        <Text className="font-body text-sm text-vupth-textSecondary">{rotulo}</Text>
        <View className="w-5 h-5 items-center justify-center rounded-full bg-vupth-surface">
          <Text className="font-heading text-xs text-vupth-textPrimary">i</Text>
        </View>
      </Pressable>
      {aberto && (
        <View testID={`${testID}-texto`} className="bg-vupth-greenTint rounded-card p-3 mt-2">
          <Text className="font-heading text-sm text-vupth-onGreenTint">Calculado pelo app.</Text>
          <Text className="font-body text-sm text-vupth-onGreenTint">Confira o valor no próprio Asaas.</Text>
        </View>
      )}
    </View>
  );
}

function Balanco({ aReceber, aPagar, pendentes }: { aReceber: number; aPagar: number; pendentes: Pendente[] }) {
  const liquido = aReceber - aPagar;
  return (
    <View className="mt-5">
      <RotuloComInfo rotulo="A receber" testID="balanco-info" />
      <Text testID="balanco-a-receber" className="font-display text-xxl text-vupth-textPrimary mt-1">
        {formatarReais(aReceber)}
      </Text>
      <Text className="font-body text-sm text-vupth-textSecondary mt-4">A pagar</Text>
      <Text testID="balanco-a-pagar" className="font-display text-xxl text-vupth-textPrimary mt-1">
        {formatarReais(aPagar)}
      </Text>
      <View className="flex-row items-center justify-between bg-vupth-surface rounded-card p-4 mt-4">
        <Text className="font-body text-base text-vupth-textPrimary">Líquido</Text>
        <Text
          testID="balanco-liquido"
          className={`font-heading text-base ${liquido < 0 ? "text-vupth-danger" : "text-vupth-textPrimary"}`}
        >
          {liquido === 0 ? formatarReais(0) : valorComSinal(liquido < 0 ? "OUT" : "IN", liquido)}
        </Text>
      </View>
      <Text className="font-body text-xs text-vupth-textSecondary mt-5">Fluxo em aberto</Text>
      {pendentes.length === 0 && (
        <Text testID="balanco-vazio" className="font-body text-sm text-vupth-textSecondary mt-2">
          Nada a receber nem a pagar.
        </Text>
      )}
      {pendentes.map((p, i) => {
        const { titulo, detalhe } = textoDoPendente(p);
        return <Linha key={`${p.type}-${p.attendance_id ?? ""}-${i}`} testID={`balanco-linha-${i}`} titulo={titulo} detalhe={detalhe} direcao={p.direction} valor={p.amount} />;
      })}
    </View>
  );
}

function Linha({
  titulo,
  detalhe,
  direcao,
  valor,
  testID,
  onPress,
}: {
  titulo: string;
  detalhe: string;
  direcao: Direcao;
  valor: number;
  testID: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      className="flex-row items-center justify-between py-3 border-b border-vupth-border active:opacity-70"
    >
      <View className="flex-1 pr-3">
        <Text className="font-body text-base text-vupth-textPrimary" numberOfLines={1}>
          {titulo}
        </Text>
        {!!detalhe && <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{detalhe}</Text>}
      </View>
      <Text className={`font-heading text-base ${direcao === "OUT" ? "text-vupth-danger" : "text-vupth-textPrimary"}`}>
        {valorComSinal(direcao, valor)}
      </Text>
    </Pressable>
  );
}
