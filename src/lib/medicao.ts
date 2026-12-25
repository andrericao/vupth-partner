import { aguardarAbertura, emModoSeguro } from "@lib/aberturas";
import { gravarItem, lerItem, removerItem } from "@lib/armazenamentoOpcional";

// posthog-no-app (DEC-490, 493, 495 e 501): os 12 passos aprovados, por HTTP e sem
// biblioteca (nada nativo, nada de captura automatica nem gravacao de tela).
// - So sai o que esta em EVENTOS: opcoes fechadas, nunca texto livre, valor ou id do servidor.
// - Desligada ate a Privacidade estar publicada: exige a chave geral E a chave do projeto.
// - Sem fila de envio: sem rede o evento se perde, e desligar no Perfil nao deixa nada pendente.
const SERVIDOR = "https://us.i.posthog.com/i/v0/e/";
const CHAVE_ID = "vupth_medicao_id";
const CHAVE_DESLIGADA = "vupth_medicao_desligada";

const SIM_NAO = ["sim", "nao"] as const;

export const EVENTOS = {
  abriu_o_app: { perfil: ["dono", "profissional", "os_dois", "nenhum"] },
  criou_a_conta: {},
  criou_o_perfil: { tipo: ["profissional", "loja"] },
  entrou_na_loja: { caminho: ["pedido", "convite", "loja_propria"] },
  cadastrou_servico: { primeiro: SIM_NAO },
  comecou_a_trabalhar: { modo: ["fila", "so_agenda"], dia_fechado: SIM_NAO },
  tentou_abrir_a_loja: {
    resultado: ["abriu", "ninguem_trabalhando", "falta_servico", "falta_horario", "dia_fechado", "outro"],
  },
  liberou_a_agenda: { dias: ["1", "2_a_7", "mais_de_7"] },
  respondeu_solicitacao: { resposta: ["aceitou", "recusou"] },
  iniciou_atendimento: { origem: ["app", "sem_app", "agendado"] },
  finalizou_atendimento: {},
  confirmou_pagamento: {},
} as const;

type Eventos = typeof EVENTOS;
export type NomeDoEvento = keyof Eventos;
export type DadosDoEvento<N extends NomeDoEvento> = {
  [C in keyof Eventos[N]]: Eventos[N][C] extends readonly (infer O)[] ? O : never;
};

type Config = { ligada?: string; chave?: string };
const configDoBundle = (): Config => ({
  ligada: process.env.EXPO_PUBLIC_MEDICAO,
  chave: process.env.EXPO_PUBLIC_POSTHOG_KEY,
});

/** A chave geral. A phx_ e segredo e nunca vale aqui: so a do projeto, phc_. */
export function medicaoDisponivel(c: Config = configDoBundle()): boolean {
  return c.ligada === "true" && !!c.chave?.startsWith("phc_");
}

/** O evento esta na lista, com exatamente os campos e as opcoes dela? */
export function eventoPermitido(nome: string, dados: Record<string, unknown>): boolean {
  if (!Object.prototype.hasOwnProperty.call(EVENTOS, nome)) return false;
  const campos: Record<string, readonly string[]> = EVENTOS[nome as NomeDoEvento];
  const enviados = Object.keys(dados);
  return (
    enviados.length === Object.keys(campos).length &&
    enviados.every((c) => campos[c]?.includes(dados[c] as string) === true)
  );
}

// Aleatorio e so da medicao: nao sai do servidor nem do aparelho. Nao e segredo.
function novoId(): string {
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

let idAtual: Promise<string> | null = null;

function identificador(): Promise<string> {
  idAtual ??= (async () => {
    const guardado = await lerItem(CHAVE_ID);
    if (guardado) return guardado;
    const id = novoId();
    await gravarItem(CHAVE_ID, id);
    return id;
  })();
  return idAtual;
}

/** Ao sair da conta e ao exclui-la: o que vier depois nao se liga ao que veio antes. */
export async function trocarIdentificador(): Promise<void> {
  const id = novoId();
  idAtual = Promise.resolve(id);
  if (!(await gravarItem(CHAVE_ID, id))) await removerItem(CHAVE_ID);
}

// Sem o armazenamento (binario antigo), a escolha vale ate fechar o app.
let desligadaAgora: boolean | null = null;

/** O botao "Medicao de uso" do Perfil: vem ligado (DEC-493). */
export async function medicaoLigadaPelaPessoa(): Promise<boolean> {
  if (desligadaAgora === null) {
    const guardado = (await lerItem(CHAVE_DESLIGADA)) === "1";
    // O toque no botao durante a leitura vale mais que o guardado.
    desligadaAgora ??= guardado;
  }
  return !desligadaAgora;
}

/** Devolve se a escolha ficou guardada. */
export async function ligarMedicao(ligada: boolean): Promise<boolean> {
  desligadaAgora = !ligada;
  return gravarItem(CHAVE_DESLIGADA, ligada ? "0" : "1");
}

/** Chamar DEPOIS de o servidor aceitar a acao. Nunca lanca nem segura a tela. */
export async function medir<N extends NomeDoEvento>(
  nome: N,
  dados: DadosDoEvento<N>,
  config: Config = configDoBundle()
): Promise<void> {
  try {
    if (!medicaoDisponivel(config) || !eventoPermitido(nome, dados)) return;
    const quando = new Date().toISOString();
    await aguardarAbertura();
    if (emModoSeguro()) return;
    const id = await identificador();
    if (!(await medicaoLigadaPelaPessoa())) return;
    await fetch(SERVIDOR, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: config.chave,
        event: nome,
        distinct_id: id,
        timestamp: quando,
        // `app`: diz de qual app veio, mesmo com um projeto por app (DEC-529).
        // Sem perfil de pessoa e sem procurar a cidade pelo IP.
        properties: { ...dados, $process_person_profile: false, $geoip_disable: true, app: "partner" },
      }),
    });
  } catch {
    // medir nunca atrapalha o uso
  }
}
