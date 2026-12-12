import { router } from "expo-router";

// aviso-abre-tela-do-profissional (DEC-339, Andre 12/12): tocar no aviso de
// solicitacao de atendimento ou de agendamento (CUT_REQUESTED) abre a tela do
// profissional, nao a do dono.
//
// O defeito: com o app fechado, o toque navegava ANTES da abertura terminar, e a
// cortina (app/index.tsx -> CortinaDeMarca) fazia o router.replace para a rota de
// entrada por cima — o dono caia no painel dele. Agora o destino espera a abertura:
// a cortina, depois do replace, libera e o destino entra empilhado (o voltar leva
// ao inicio).

let pendente: string | null = null;
let pronto = false;

type Navegar = (rota: string) => void;
const empilhar: Navegar = (rota) => router.push(rota as never);

/** Vai ao destino do aviso agora, ou guarda ate a abertura do app terminar. */
export function irParaODestino(rota: string, navegar: Navegar = empilhar): void {
  if (pronto) {
    navegar(rota);
    return;
  }
  pendente = rota;
}

/**
 * A abertura terminou (a cortina ja trocou a tela). Com a sessao aberta, o
 * destino guardado entra agora; sem ela (tela de login), e descartado.
 */
export function liberarDestino(logado: boolean, navegar: Navegar = empilhar): void {
  pronto = true;
  const rota = pendente;
  pendente = null;
  if (rota && logado) navegar(rota);
}

/** So para os testes. */
export function _zerarDestino(): void {
  pendente = null;
  pronto = false;
}

// Toques ja tratados (o listener e a ultima resposta podem trazer o mesmo).
const tratados = new Set<string>();

/** true na primeira vez que o toque aparece; false se ja foi tratado. */
export function primeiroToque(id: string | null | undefined): boolean {
  if (!id) return true;
  if (tratados.has(id)) return false;
  tratados.add(id);
  return true;
}

/** So para os testes. */
export function _zerarToques(): void {
  tratados.clear();
}
