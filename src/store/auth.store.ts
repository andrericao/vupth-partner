import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { api, aoContaDesativada, renovarSessao } from "@lib/api";
import { getRolesFromToken, decodeToken } from "@lib/jwt";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { unregisterDevice } from "@lib/push";
import { limparDadosDaConta } from "@lib/limparDadosDaConta";
import { medir, trocarIdentificador } from "@lib/medicao";
import { CABECALHO_MODO, modoCookieLigado, papeisDoUsuario } from "@lib/modoCookieWeb";

type User = {
  id: string;
  email: string;
  roles: string[];
};

/**
 * desativar-conta (c0f5b17): "boas-vindas" no login de uma conta desativada;
 * "bloqueado" quando, no "So consultar", algo da operacao deu 403
 * ACCOUNT_DEACTIVATED. Os dois oferecem Reativar ou So consultar.
 */
export type AvisoDeReativar = "boas-vindas" | "bloqueado";

type AuthState = {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** A conta logada esta desativada (o login nao reativa sozinho). */
  contaDesativada: boolean;
  avisoDeReativar: AvisoDeReativar | null;

  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  updateEmail: (email: string) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  refreshToken: () => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (currentPassword: string) => Promise<void>;
  deactivateAccount: (currentPassword: string) => Promise<void>;
  reactivateAccount: () => Promise<void>;
  soConsultar: () => void;
  loadStoredTokens: () => Promise<void>;
};

/**
 * conferir-dados-ao-sair (18/12): o servidor so derruba a sessao com o refresh token no corpo; sem ele
 * recusava, e a sessao seguia viva por ate 7 dias. Se o acesso venceu e o interceptor renovou no meio
 * do pedido, o token enviado e o velho: o Backend derruba a sessao inteira, o novo tambem cai.
 */
async function encerrarNoServidor() {
  try {
    if (modoCookieLigado()) {
      await api.post("/auth/web/logout");
      return;
    }
    const refreshToken = await SecureStore.getItemAsync("vupth_refresh_token");
    if (refreshToken) await api.post("/auth/logout", { refresh_token: refreshToken });
  } catch {
    // sem rede: sai do aparelho do mesmo jeito
  }
}

// posthog-sem-visitante (DEC-510): sem entrar, nada e medido. O cadastro entra logo em seguida, e so
// ai a conta criada conta, uma vez.
let contaRecemCriada: string | null = null;
function medirContaCriada(email: string) {
  if (contaRecemCriada === email) void medir("criou_a_conta", {});
  contaRecemCriada = null;
}

async function limparSessaoLocal() {
  await SecureStore.deleteItemAsync("vupth_access_token");
  await SecureStore.deleteItemAsync("vupth_refresh_token");
  await limparDadosDaConta();
  // posthog-no-app: o codigo da medicao nao atravessa de uma conta para outra.
  await trocarIdentificador();
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  contaDesativada: false,
  avisoDeReativar: null,

  login: async (email, password) => {
    // token-web-httponly (DEC-179): na web com a chave ligada, os tokens vem so
    // em cookie HttpOnly e os papeis saem do user da resposta.
    if (modoCookieLigado()) {
      const { data } = await api.post(
        "/auth/login",
        { email, password },
        { headers: { [CABECALHO_MODO]: "cookie" } }
      );
      await limparDadosDaConta();
      const desativada = data.deactivated === true;
      set({
        user: { id: data.user.id, email: data.user.email, roles: papeisDoUsuario(data.user) },
        isAuthenticated: true,
        contaDesativada: desativada,
        avisoDeReativar: desativada ? "boas-vindas" : null,
      });
      medirContaCriada(email);
      return;
    }

    const { data } = await api.post("/auth/login", { email, password });
    await limparDadosDaConta();

    await SecureStore.setItemAsync(
      "vupth_access_token",
      data.tokens.access_token
    );
    await SecureStore.setItemAsync(
      "vupth_refresh_token",
      data.tokens.refresh_token
    );

    const roles = getRolesFromToken(data.tokens.access_token);

    // Conta desativada: entra, mas o app pergunta se reativa (c0f5b17).
    const desativada = data.deactivated === true;
    set({
      user: { id: data.user.id, email: data.user.email, roles },
      isAuthenticated: true,
      contaDesativada: desativada,
      avisoDeReativar: desativada ? "boas-vindas" : null,
    });
    medirContaCriada(email);
  },

  register: async (email, password) => {
    await api.post("/auth/register", { email, password });
    contaRecemCriada = email;
  },

  // Os endpoints de /profile retornam novos tokens (o email muda o subject do JWT).
  // Persistimos os tokens novos e atualizamos o usuario para nao deslogar.
  updateEmail: async (email) => {
    const { data } = await api.patch("/profile/update-email/me", { email });

    // Modo cookie (DEC-179): nada de token guardado no navegador.
    if (modoCookieLigado()) {
      set((state) => ({
        user: state.user ? { ...state.user, email: data.user?.email ?? email } : null,
      }));
      return;
    }
    await SecureStore.setItemAsync("vupth_access_token", data.tokens.access_token);
    await SecureStore.setItemAsync("vupth_refresh_token", data.tokens.refresh_token);

    const roles = getRolesFromToken(data.tokens.access_token);
    set((state) => ({
      user: state.user
        ? { ...state.user, email: data.user?.email ?? email, roles }
        : null,
    }));
  },

  // Breaking backend 2026-07-23: exige a senha ATUAL (conferida com
  // PasswordEncoder.matches). Errada => 401 CURRENT_PASSWORD_INVALID (erro de
  // campo, tratado no interceptor sem refresh/logout); ausente => 422.
  updatePassword: async (currentPassword, newPassword) => {
    const { data } = await api.patch("/profile/update-password/me", {
      current_password: currentPassword,
      password: newPassword,
    });

    // Modo cookie (DEC-179): nada de token guardado no navegador.
    if (modoCookieLigado()) {
      set((state) => ({
        user: state.user ? { ...state.user, email: data.user?.email ?? state.user.email } : null,
      }));
      return;
    }
    await SecureStore.setItemAsync("vupth_access_token", data.tokens.access_token);
    await SecureStore.setItemAsync("vupth_refresh_token", data.tokens.refresh_token);

    const roles = getRolesFromToken(data.tokens.access_token);
    set((state) => ({
      user: state.user ? { ...state.user, roles } : null,
    }));
  },

  // Esqueci minha senha (S7, backend fatia 1 2026-07-20): codigo de 6 digitos
  // por e-mail (validade 15min, uso unico, max 5 tentativas). Endpoints
  // PUBLICOS — nada de token/estado. O backend responde 200 SEMPRE no
  // forgot-password (anti-enumeracao de e-mails), entao a tela nao tem como
  // saber se o e-mail existe — o texto de sucesso deve refletir isso.
  forgotPassword: async (email) => {
    await api.post("/auth/forgot-password", { email });
  },

  resetPassword: async (email, code, newPassword) => {
    await api.post("/auth/reset-password", { email, code, new_password: newPassword });
  },

  refreshToken: async () => {
    // Modo cookie: renova pelo cookie (204); os papeis nao mudam numa renovacao.
    if (modoCookieLigado()) {
      await renovarSessao();
      return;
    }
    const refreshToken = await SecureStore.getItemAsync("vupth_refresh_token");
    if (!refreshToken) return;

    // um-refresh-por-vez (PAR-17): o mesmo voo do interceptor, nunca outro.
    const data = await renovarSessao();

    const roles = getRolesFromToken(data.access_token);

    set((state) => ({
      user: state.user ? { ...state.user, roles } : null,
    }));
  },

  logout: async () => {
    // Desregistra o device do push antes de derrubar a sessao (best-effort).
    try {
      const pushToken = await SecureStore.getItemAsync("vupth_push_token");
      if (pushToken) {
        await unregisterDevice(pushToken);
        await SecureStore.deleteItemAsync("vupth_push_token");
      }
    } catch {}

    await encerrarNoServidor();

    await limparSessaoLocal();
    set({ user: null, isAuthenticated: false, contaDesativada: false, avisoDeReativar: null });
  },

  // Exclusao de conta (bloqueio de publicacao: lojas + LGPD). Contrato do
  // backend de 07/08, o mesmo do client: senha atual no CORPO do DELETE (sem
  // corpo volta 400). O backend ANONIMIZA: o dado pessoal some e o historico do
  // atendimento fica, porque ele tambem e do estabelecimento.
  //
  // Depois do 204 o token para de autenticar no request seguinte. Por isso o
  // push e desregistrado ANTES, e o fim da sessao e so local — um
  // `/auth/logout` agora tomaria 401 e ainda tentaria renovar.
  // Erro (senha errada, bloqueio 409) sobe para a tela e a sessao continua.
  deleteAccount: async (currentPassword) => {
    try {
      const pushToken = await SecureStore.getItemAsync("vupth_push_token");
      if (pushToken) await unregisterDevice(pushToken);
    } catch {}

    await api.delete("/profile/delete/me", {
      data: { current_password: currentPassword },
    });

    try {
      await SecureStore.deleteItemAsync("vupth_push_token");
    } catch {}
    await limparSessaoLocal();
    set({ user: null, isAuthenticated: false, contaDesativada: false, avisoDeReativar: null });
  },

  // Desativar (c0f5b17): reversivel — volta entrando de novo. Como no apagar,
  // o push sai ANTES (depois o token ja nao autentica) e o fim da sessao e so
  // local. Erro (senha, 409) sobe para a tela e a sessao continua.
  deactivateAccount: async (currentPassword) => {
    try {
      const pushToken = await SecureStore.getItemAsync("vupth_push_token");
      if (pushToken) await unregisterDevice(pushToken);
    } catch {}

    await api.post("/profile/deactivate/me", { current_password: currentPassword });

    try {
      await SecureStore.deleteItemAsync("vupth_push_token");
    } catch {}
    await limparSessaoLocal();
    set({ user: null, isAuthenticated: false, contaDesativada: false, avisoDeReativar: null });
  },

  reactivateAccount: async () => {
    await api.post("/profile/reactivate/me");
    set({ contaDesativada: false, avisoDeReativar: null });
  },

  soConsultar: () => set({ avisoDeReativar: null }),

  loadStoredTokens: async () => {
    // Modo cookie: o app nao le o token (HttpOnly). Quem diz se ha sessao e o
    // GET /profile/me; sem sessao (401 que nem a renovacao salva), vai ao login.
    if (modoCookieLigado()) {
      try {
        const { data } = await api.get("/profile/me");
        await Promise.all([
          useEstablishmentStore.getState().restoreEstablishment(),
          useProfessionalStore.getState().restoreProfessional(),
        ]);
        set({
          user: { id: data.id ?? "", email: data.email ?? "", roles: papeisDoUsuario(data) },
          isAuthenticated: true,
          isLoading: false,
        });
      } catch {
        set({ isLoading: false });
      }
      return;
    }

    const token = await SecureStore.getItemAsync("vupth_access_token");
    if (!token) {
      set({ isLoading: false });
      return;
    }

    // O JWT ja carrega sub (id), email e roles — restaura os 3 no cold start.
    // Antes so pegava os roles e deixava id/email vazios, entao apos reabrir o
    // app as Configuracoes mostravam e-mail em branco.
    const payload = decodeToken(token);

    await Promise.all([
      useEstablishmentStore.getState().restoreEstablishment(),
      useProfessionalStore.getState().restoreProfessional(),
    ]);

    set({
      user: {
        id: payload?.sub ?? "",
        email: payload?.email ?? "",
        // Pelo normalizador, nao pelo payload cru: o backend manda os papeis
        // como STRING ("ROLE_OWNER,ROLE_CLIENT"), e ler direto daqui devolvia
        // essa string tipada como array. Era o mesmo defeito do
        // `getRolesFromToken`, num segundo lugar — o tsc so achou depois que o
        // tipo do payload passou a dizer a verdade.
        roles: getRolesFromToken(token),
      },
      isAuthenticated: true,
      isLoading: false,
    });
  },
}));

// O 403 ACCOUNT_DEACTIVATED de qualquer tela reabre o "Reativar".
aoContaDesativada(() =>
  useAuthStore.setState({ contaDesativada: true, avisoDeReativar: "bloqueado" })
);
