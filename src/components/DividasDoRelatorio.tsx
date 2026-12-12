import { View, Text, Pressable } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AvisoDeDivida } from "@components/AvisoDeDivida";
import {
  buscarDivida,
  CHAVE_DIVIDA,
  ehAbatimento,
  abatimentoAAbater,
  itensDaDivida,
  type DividaPorFora,
} from "@lib/dividaPorFora";
import { formatarReais } from "@lib/dinheiro";
import { abrirDialogo } from "@store/dialogo.store";

type Item = DividaPorFora["items"][number];

const ORIGENS: Record<string, string> = {
  CARD: "cartão",
  CASH: "dinheiro",
  NOTE: "nota",
  PIX: "Pix",
};

export function dataCurta(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/**
 * abatimento-na-divida (DEC-343): o texto de cada linha. O abatimento (ate R$ 5
 * de um servico pago pelo Asaas) aparece com sinal de menos; o que ainda espera
 * a cobranca ser paga vem marcado "a abater" e nao conta no saldo.
 */
export function linhaDaDivida(i: Item): { titulo: string; detalhe: string; valor: string; dialogo: string } {
  const teste = i.simulated ? " (teste)" : "";
  if (ehAbatimento(i)) {
    const valor = formatarReais(Math.abs(Number(i.amount) || 0));
    const aAbater = abatimentoAAbater(i);
    return {
      titulo: aAbater ? "A abater da dívida" : "Abatido da dívida",
      detalhe: `${dataCurta(i.created_at)} · serviço pago pelo app${aAbater ? " · a abater" : ""}`,
      valor: `− ${valor}`,
      dialogo: aAbater
        ? `${dataCurta(i.created_at)} · serviço pago pelo app. ${valor} serão abatidos da dívida quando o pagamento for confirmado.`
        : `${dataCurta(i.created_at)} · serviço pago pelo app. ${valor} abatidos da dívida com o app${teste}.`,
    };
  }
  return {
    titulo: "Atendimento recebido por fora",
    detalhe: `${dataCurta(i.created_at)} · ${origemDaDivida(i.origin)}${i.simulated ? " · teste" : ""}`,
    valor: formatarReais(i.amount),
    dialogo: `${dataCurta(i.created_at)} · ${origemDaDivida(i.origin)} · dívida de ${formatarReais(i.amount)} com o app${teste}.`,
  };
}

export function origemDaDivida(origin?: string | null): string {
  return (origin && ORIGENS[origin.toUpperCase()]) || "fora do app";
}

/**
 * dividas-e-pendentes-no-relatorio (Andre, 29/10): a divida com o app mora SO no Relatorios
 * (saiu da Fila). A regra da DEC-109 segue: cada corte recebido por fora deixa a sua divida.
 * Cada linha abre o atendimento de origem (cliente nao vem no contrato: data, forma e valor).
 */
export function DividasDoRelatorio({
  abrir = abrirDialogo,
}: {
  abrir?: typeof abrirDialogo;
}) {
  const { data } = useQuery({
    queryKey: CHAVE_DIVIDA,
    queryFn: buscarDivida,
    staleTime: 60_000,
    retry: false,
  });
  const itens = itensDaDivida(data?.items);

  async function abrirItem(i: Item) {
    const l = linhaDaDivida(i);
    await abrir({
      titulo: l.titulo,
      mensagem: l.dialogo,
      botoes: [{ texto: "Fechar", estilo: "cancel" as const }],
    });
  }

  return (
    <View testID="dividas-do-relatorio" className="mt-4 gap-3">
      <Text className="font-heading text-xl text-vupth-textPrimary">
        Dívidas
      </Text>
      <AvisoDeDivida />
      {itens.length === 0 ? (
        <Text
          testID="dividas-vazio"
          className="font-body text-sm text-vupth-textSecondary"
        >
          Nenhuma dívida com o app.
        </Text>
      ) : (
        <View className="bg-vupth-surface rounded-card px-4">
          {itens.map((i, n) => {
            const l = linhaDaDivida(i);
            const abat = ehAbatimento(i);
            return (
            <Pressable
              key={`${i.attendance_id}-${i.origin ?? ""}`}
              testID={abat ? `abatimento-${i.attendance_id}` : `divida-${i.attendance_id}`}
              accessibilityRole="button"
              onPress={() => abrirItem(i)}
              className={`flex-row items-center gap-3 py-3 active:opacity-70 ${n > 0 ? "border-t border-vupth-border" : ""}`}
            >
              <View className="flex-1">
                <Text className="font-body text-sm font-semibold text-vupth-textPrimary">
                  {l.titulo}
                </Text>
                <Text className="font-body text-xs text-vupth-textSecondary">
                  {l.detalhe}
                </Text>
              </View>
              <Text
                className={`font-heading text-sm ${abat ? "text-vupth-textPrimary" : "text-vupth-danger"}`}
              >
                {l.valor}
              </Text>
              <Text className="font-body text-lg text-vupth-textSecondary">
                ›
              </Text>
            </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
