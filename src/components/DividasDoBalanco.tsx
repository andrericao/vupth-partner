import { View, Text, Pressable } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AvisoDeDivida } from "@components/AvisoDeDivida";
import {
  buscarDivida,
  CHAVE_DIVIDA,
  ehAbatimento,
  abatimentoAAbater,
  itensDaDivida,
  textoDaDivida,
  type DividaPorFora,
} from "@lib/dividaPorFora";
import { formatarReais } from "@lib/dinheiro";
import { abrirDialogo, type LinhaDoDialogo } from "@store/dialogo.store";

type Item = DividaPorFora["items"][number];

// payment_method do Backend (PaymentMethod): como o profissional disse que recebeu.
const FORMAS: Record<string, string> = {
  PIX: "Pix",
  CARTAO: "cartão",
  DINHEIRO: "dinheiro",
  NOTA: "nota",
  // nomes antigos do campo origin (antes do #168)
  CARD: "cartão",
  CASH: "dinheiro",
  NOTE: "nota",
};

function dataValida(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function dataCurta(iso?: string | null): string {
  const d = dataValida(iso);
  return d ? d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—";
}

/** "20/10 às 15:00", para o modal (DEC-347: data e hora do atendimento). */
export function dataEHora(iso?: string | null): string {
  const d = dataValida(iso);
  if (!d) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dataCurta(iso)} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function origemDaDivida(forma?: string | null): string {
  return (forma && FORMAS[forma.toUpperCase()]) || "fora do app";
}

/** A data da linha: a do atendimento; sem ela (Backend antigo), a da divida. */
function dataDoItem(i: Item): string | null | undefined {
  return i.attendance_at ?? i.created_at;
}

function servicosDoItem(i: Item): string | null {
  const nomes = (i.service_names ?? []).filter((n) => !!n && n.trim());
  return nomes.length ? nomes.join(", ") : null;
}

function reais(v: unknown): string {
  return formatarReais(Math.abs(Number(v) || 0));
}

/**
 * DEC-347: a linha da divida mostra data, valor e servico. O abatimento (ate R$ 5 de
 * um servico pago pelo Asaas) vem com sinal de menos; o que ainda espera a cobranca ser
 * paga vem marcado "a abater" (DEC-343).
 */
export function linhaDaDivida(i: Item): { titulo: string; detalhe: string; valor: string } {
  const teste = i.simulated ? " · teste" : "";
  const servico = servicosDoItem(i);
  if (ehAbatimento(i)) {
    const aAbater = abatimentoAAbater(i);
    return {
      titulo: servico ?? (aAbater ? "A abater da dívida" : "Abatido da dívida"),
      detalhe: `${dataCurta(dataDoItem(i))} · ${aAbater ? "a abater" : "abatido da dívida"}${teste}`,
      valor: `− ${reais(i.amount)}`,
    };
  }
  return {
    titulo: servico ?? "Atendimento recebido por fora",
    detalhe: `${dataCurta(dataDoItem(i))} · ${origemDaDivida(i.payment_method ?? i.origin)}${teste}`,
    valor: formatarReais(Number(i.amount) || 0),
  };
}

/**
 * DEC-347: o modal do atendimento — servico, cliente, data e hora, quanto e como foi pago,
 * a parte do profissional e a taxa do app que foi para a divida; no abatimento, a data em
 * que foi abatido. O mesmo modal serve o Balanco e o historico do periodo (DEC-348).
 */
export function detalheDaDivida(i: Item): { titulo: string; mensagem: string; linhas: LinhaDoDialogo[] } {
  const linhas: LinhaDoDialogo[] = [];
  const add = (rotulo: string, valor: string | null | undefined) => {
    if (valor) linhas.push({ rotulo, valor });
  };
  const abat = ehAbatimento(i);
  add("Serviço", servicosDoItem(i));
  add("Cliente", i.client_name);
  add("Data e hora", dataValida(dataDoItem(i)) ? dataEHora(dataDoItem(i)) : null);
  add("Pago", i.paid_amount != null ? reais(i.paid_amount) : null);
  add("Forma", abat ? "pelo app" : origemDaDivida(i.payment_method ?? i.origin));
  add("Sua parte", i.professional_share != null ? reais(i.professional_share) : null);

  const teste = i.simulated ? " (teste)" : "";
  let mensagem: string;
  if (abat) {
    const valor = reais(i.amount);
    mensagem = abatimentoAAbater(i)
      ? `${valor} serão abatidos da dívida quando o pagamento for confirmado.`
      : `${valor} abatidos da dívida em ${dataCurta(i.abated_at ?? i.created_at)}${teste}.`;
  } else {
    const taxa = i.app_fee != null ? i.app_fee : i.amount;
    mensagem = `Taxa do app não paga: ${reais(taxa)}, somada à sua dívida${teste}.`;
  }
  return {
    titulo: abat ? "Abatimento da dívida" : "Dívida do atendimento",
    mensagem,
    linhas,
  };
}

/** As linhas de dividas (Balanco e historico do periodo); cada uma abre o modal. */
export function ListaDeDividas({
  itens,
  abrir = abrirDialogo,
  prefixo = "",
}: {
  itens: Item[];
  abrir?: typeof abrirDialogo;
  prefixo?: string;
}) {
  async function abrirItem(i: Item) {
    const d = detalheDaDivida(i);
    await abrir({
      titulo: d.titulo,
      mensagem: d.mensagem,
      linhas: d.linhas,
      botoes: [{ texto: "Fechar", estilo: "cancel" as const }],
    });
  }
  return (
    <View className="bg-vupth-surface rounded-card px-4">
      {itens.map((i, n) => {
        const l = linhaDaDivida(i);
        const abat = ehAbatimento(i);
        return (
          <Pressable
            key={`${i.attendance_id}-${i.origin ?? ""}`}
            testID={`${prefixo}${abat ? "abatimento" : "divida"}-${i.attendance_id}`}
            accessibilityRole="button"
            onPress={() => abrirItem(i)}
            className={`flex-row items-center gap-3 py-3 active:opacity-70 ${n > 0 ? "border-t border-vupth-border" : ""}`}
          >
            <View className="flex-1">
              <Text className="font-body text-sm font-semibold text-vupth-textPrimary">{l.titulo}</Text>
              <Text className="font-body text-xs text-vupth-textSecondary">{l.detalhe}</Text>
            </View>
            <Text className={`font-heading text-sm ${abat ? "text-vupth-textPrimary" : "text-vupth-danger"}`}>
              {l.valor}
            </Text>
            <Text className="font-body text-lg text-vupth-textSecondary">›</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * relatorios-sem-repetidas (DEC-410): a aba Dividas saiu do Relatorios e o conteudo dela veio para o
 * Balanco: o aviso com o Pix de cobranca (passou do limite) e cada divida em aberto, com o modal.
 * Retrato atual (DEC-348), nao segue o periodo. Sem divida nem aviso: nada.
 */
export function DividasDoBalanco({ abrir = abrirDialogo }: { abrir?: typeof abrirDialogo }) {
  const { data } = useQuery({
    queryKey: CHAVE_DIVIDA,
    queryFn: buscarDivida,
    staleTime: 60_000,
    retry: false,
  });
  const itens = itensDaDivida(data?.items);
  if (itens.length === 0 && !textoDaDivida(data)) return null;

  return (
    <View testID="dividas-do-balanco" className="mt-6 gap-3">
      <Text className="font-heading text-xl text-vupth-textPrimary">Dívidas</Text>
      <AvisoDeDivida />
      {itens.length > 0 && <ListaDeDividas itens={itens} abrir={abrir} />}
    </View>
  );
}
