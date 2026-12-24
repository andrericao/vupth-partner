import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { useAuthStore } from "@store/auth.store";

// sair-da-loja-antes-de-criar (DEC-513, Andre 24/12): para criar uma loja, quem esta vinculado a uma
// loja sai dela primeiro. Excecao: a loja atual e da propria pessoa, e a nova e outra unidade (filial).

/** A loja de outra pessoa em que ela atende agora; `null` = pode criar. Erro de rede sobe: sem saber, nao cria. */
export async function lojaDeOutraPessoa(): Promise<{ nome: string | null } | null> {
  const papeis = useAuthStore.getState().user?.roles ?? [];
  if (!papeis.includes("PROFESSIONAL")) return null;
  const me = await api
    .get("/professional/me")
    .then((r) => r.data)
    .catch((e) => {
      // Papel sem perfil ainda: nao ha vinculo.
      if (e?.response?.status === 404) return null;
      throw e;
    });
  const atual: string | null = me?.establishment_id ?? me?.establishmentId ?? null;
  if (!atual) return null;
  // GET /establishment/mine e so do dono: quem nao e dono nao tem unidade propria.
  if (papeis.includes("OWNER")) {
    const { data } = await api.get<{ id: string }[]>("/establishment/mine");
    if (Array.isArray(data) && data.some((l) => l.id === atual)) return null;
  }
  return { nome: me.establishment_name ?? me.establishmentName ?? null };
}

export function avisoDeSairAntes(nomeDaLoja?: string | null) {
  return {
    titulo: "Você atende em outra loja",
    mensagem: `Para criar uma loja, saia ${nomeDaLoja?.trim() ? `de ${nomeDaLoja.trim()}` : "dela"} primeiro.`,
    confirmar: "Ir para Vínculo",
    cancelar: "Agora não",
  };
}

/** Pode criar uma loja agora? Se nao, avisa; `irParaVinculo` e onde a pessoa sai da loja. */
export async function podeCriarLoja(irParaVinculo: () => void): Promise<boolean> {
  const loja = await lojaDeOutraPessoa();
  if (!loja) return true;
  if (await confirmar(avisoDeSairAntes(loja.nome))) irParaVinculo();
  return false;
}

/** 409 do servidor (contrato de 24/12) ao criar a loja, ainda preso a outra. Foi esse o erro? Entao ja avisou. */
export async function avisouSairAntes(erro: unknown, irParaVinculo: () => void): Promise<boolean> {
  const code = (erro as { response?: { data?: { code?: string } } })?.response?.data?.code;
  if (code !== "LEAVE_ESTABLISHMENT_FIRST") return false;
  if (await confirmar(avisoDeSairAntes())) irParaVinculo();
  return true;
}

/** A porta do cadastro: avisa antes de a pessoa preencher. Sem rede, abre: o botao de criar confere de novo. */
export async function abrirCadastroDaLoja(abrir: () => void, irParaVinculo: () => void): Promise<void> {
  if (await podeCriarLoja(irParaVinculo).catch(() => true)) abrir();
}
