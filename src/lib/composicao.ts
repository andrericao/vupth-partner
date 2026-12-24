import type { ParcelasDoServidor } from "@store/professional.store";
import { estimateDesiredFromClient, taxaDoGateway, APP_PERCENT } from "@lib/pricing";

// A conta de cada atendimento do relatorio.
//
// explicar-o-relatorio (PAR-18, Andre 15/10): "o profissional (e o cliente)
// nao conseguem saber qual valor vai para o que".
// relatorio-todas-as-linhas (DEC-55, Andre 15/10): "no relatorio nao e bem
// explicacao, ele deve ter todas as linhas para que os valores batam". Cada
// atendimento e cada total listam todas as parcelas e a soma fecha no total:
//
//   cliente pagou = profissional + empresa de pagamento + app + arredondamento + outros
//
// DEC-54: as taxas incidem sobre o total ja arredondado (2% do app); o gateway
// e, desde a DEC-91, o maior entre R$ 1,99 e R$ 0,49 + 2,99% do preco, por
// servico (como o Backend soma); o arredondamento e o que sobra, e fecha a conta.
// Ex.: R$ 53,90 = 50,00 + 2,08 + 1,08 + 0,74.
//
// O atendimento so traz o total (`totalValue`); a parte do profissional vem do
// servico cadastrado (`pro_receives`, gravado desde 18/09). Servico com preco
// antigo ou apagado tem a parte ESTIMADA pelo preco (o preco menos as duas
// taxas, src/lib/pricing.ts), e a conta avisa.

/** As taxas (DEC-54, DEC-91) moram no pricing.ts, num lugar so. */
const TAXA_DO_APP = APP_PERCENT / 100;

type ServicoDoAtendimento = { id: string; customName: string };
type MeuServico = {
  id: string;
  customName?: string;
  price: number;
  pro_receives?: number | null;
  base_price?: number | null;
};

export type Composicao = {
  clientePagou: number;
  voceRecebeu: number;
  empresaDePagamento: number;
  app: number;
  /** O que sobra para fechar a conta (o X,90). Pode ser negativo em preco antigo. */
  arredondamento: number;
  /** O que o total tem alem dos servicos (multa, ajuste). */
  outros: number;
  /** Servicos com a parte do profissional estimada (preco antigo ou apagado). */
  estimados: string[];
};

function centavos(valor: number): number {
  // + 0: tira o -0 (53,90 - 53,90 dava -0 e o relatorio nao deve mostra-lo)
  return Math.round(valor * 100) / 100 + 0;
}

function temDivisao(s: MeuServico | undefined): s is MeuServico & { pro_receives: number; base_price: number } {
  return !!s && s.base_price != null && s.base_price > 0 && s.pro_receives != null;
}

export function composicaoDoAtendimento(
  atendimento: { totalValue: number; services: ServicoDoAtendimento[] },
  meusServicos: MeuServico[]
): Composicao {
  const porId = new Map(meusServicos.map((s) => [s.id, s]));
  const clientePagou = centavos(atendimento.totalValue);
  const estimados: string[] = [];
  const apagados: string[] = [];
  let precoConhecido = 0;
  let recebe = 0;
  let empresaDePagamento = 0;
  for (const servico of atendimento.services) {
    const meu = porId.get(servico.id);
    if (!meu) {
      apagados.push(servico.customName);
      continue;
    }
    precoConhecido += meu.price;
    empresaDePagamento += taxaDoGateway(meu.price);
    if (temDivisao(meu)) {
      recebe += meu.pro_receives;
    } else {
      recebe += estimateDesiredFromClient(meu.price);
      estimados.push(servico.customName);
    }
  }
  // Servico apagado: o preco dele e o que falta para o total; sem "outros".
  let outros = 0;
  if (apagados.length > 0) {
    const resto = Math.max(0, clientePagou - precoConhecido);
    recebe += estimateDesiredFromClient(resto);
    if (resto > 0) empresaDePagamento += taxaDoGateway(resto);
    estimados.push(...apagados);
  } else {
    outros = Math.max(0, centavos(clientePagou - precoConhecido));
  }
  const dosServicos = centavos(clientePagou - outros);
  const voceRecebeu = centavos(recebe);
  const gateway = centavos(empresaDePagamento);
  const app = centavos(dosServicos * TAXA_DO_APP);
  const arredondamento = centavos(dosServicos - voceRecebeu - gateway - app);
  return { clientePagou, voceRecebeu, empresaDePagamento: gateway, app, arredondamento, outros, estimados };
}

/**
 * valor-mostrado-e-o-da-rota (DEC-479): a conta pronta do servidor, sem calculo no app. Nulo quando
 * o servidor ainda nao manda as parcelas, ou quando ha servico de preco antigo, que ele nao divide
 * (without_split_count): ai segue a conta de antes, ate o Andre decidir como mostrar.
 */
export function contaDoServidor(p: ParcelasDoServidor | null | undefined): Composicao | null {
  if (!p || p.without_split_count > 0) return null;
  return {
    clientePagou: p.client_total,
    voceRecebeu: p.receives,
    empresaDePagamento: p.gateway_fee,
    app: p.app_fee,
    arredondamento: p.rounding_fee,
    outros: centavos(p.penalty + p.fit_in_extra - p.discount),
    estimados: [],
  };
}

/**
 * Com a taxa desligada o servidor manda as tres taxas zeradas, e a tela as mostra riscadas com o
 * valor que seria cobrado (DEC-166): so elas seguem vindo da conta do app. Sem essa conta (historico
 * incompleto), nulo: a tela fica com o resumo, como antes.
 */
export function comTaxasRiscadas(
  doServidor: Composicao | null,
  doApp: Composicao | null,
  taxasAtivas: boolean
): Composicao | null {
  if (!doServidor) return doApp;
  const zeradas = !doServidor.empresaDePagamento && !doServidor.app && !doServidor.arredondamento;
  if (taxasAtivas || !zeradas) return doServidor;
  if (!doApp) return null;
  const { empresaDePagamento, app, arredondamento, estimados } = doApp;
  return { ...doServidor, empresaDePagamento, app, arredondamento, estimados };
}

/** A conta do periodo: a soma das linhas de cada atendimento (fecha no total). */
export function somaDasContas(contas: Composicao[]): Composicao {
  const soma = (campo: keyof Omit<Composicao, "estimados">) =>
    centavos(contas.reduce((total, c) => total + c[campo], 0));
  return {
    clientePagou: soma("clientePagou"),
    voceRecebeu: soma("voceRecebeu"),
    empresaDePagamento: soma("empresaDePagamento"),
    app: soma("app"),
    arredondamento: soma("arredondamento"),
    outros: soma("outros"),
    estimados: [...new Set(contas.flatMap((c) => c.estimados))],
  };
}

/**
 * voce-recebe-com-a-chave-desligada (Andre, 07/11): com a chave desligada nada e descontado
 * do profissional, e ele recebe o total que o cliente pagou. "Outros" (multa, ajuste) fica de
 * fora, em linha propria. Com a chave ligada, recebe o valor declarado.
 */
export function voceRecebeDaConta(conta: Composicao, taxasAtivas: boolean): number {
  return taxasAtivas ? conta.voceRecebeu : centavos(conta.clientePagou - conta.outros);
}

/** Os servicos cadastrados ainda com o preco antigo (sem a divisao). */
export function servicosComPrecoAntigo(meusServicos: MeuServico[]): string[] {
  return meusServicos.filter((s) => !temDivisao(s)).map((s) => s.customName ?? "").filter(Boolean);
}

/**
 * A faixa do relatorio quando ha servico com preco antigo: diz QUAL e COMO
 * atualizar (Andre, 15/10). A conta desses atendimentos sai estimada.
 */
export function avisoDoPrecoAntigo(nomes: string[]): string | null {
  if (nomes.length === 0) return null;
  const quais =
    nomes.length === 1
      ? `O serviço ${nomes[0]} está`
      : `Os serviços ${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]} estão`;
  return `${quais} com preço antigo: a sua parte nesses atendimentos é estimada. Para atualizar: Perfil → Meus serviços → Editar → Salvar.`;
}
