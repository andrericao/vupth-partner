import { create } from "zustand";
import type { CorpoDoInicio } from "@lib/codigoDeInicio";
import { PAGINA_DO_HISTORICO } from "@lib/tetoDeBusca";
import { api } from "@lib/api";
import { medir } from "@lib/medicao";
import { atendimentoDaResposta } from "@lib/atendimentoAtual";
import type {
  AttendanceInProgress,
  AttendanceHistoryItem,
  CutRequestResponse,
  EstablishmentWithProfessionals,
  ProfessionalWithQueue,
  QueueResponse,
} from "@lib/types";

type AttendanceState = {
  professionals: ProfessionalWithQueue[];
  establishmentData: EstablishmentWithProfessionals | null;
  history: AttendanceHistoryItem[];
  isLoading: boolean;
  error: string | null;

  fetchQueue: (establishmentId: string) => Promise<void>;
  fetchProfessionalQueue: (professionalId: string, establishmentId: string) => Promise<QueueResponse>;
  addGuestAttendance: (data: { professionalId: string; establishmentId: string; serviceItemIds: string[]; clientName: string }) => Promise<QueueResponse>;
  fetchHistory: (params: {
    establishmentId?: string;
    professionalId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }) => Promise<AttendanceHistoryItem[]>;
  /**
   * historico-paginado (Backend cefac04): uma pagina de 20 do GET /attendances
   * (page de 0). A pagina 0 troca a lista; as seguintes acrescentam. Backend
   * sem paginacao devolve o array inteiro — vira uma pagina so, sem proxima.
   */
  fetchHistoryPage: (params: Record<string, string>, page: number) => Promise<{ hasNext: boolean; /** Outra busca comecou depois desta: ignorar. */ velha?: boolean }>;
  /**
   * O atendimento que o backend devolveu no `start`, guardado como REDE.
   *
   * O card "ATENDENDO AGORA" dependia so do `current_attendance` do snapshot da
   * fila; quando esse campo vem vazio durante o IN_PROGRESS, some o card e com
   * ele o Finalizar — o bloqueio do MVP. Isto nao inventa dado: e a resposta
   * que o proprio servidor deu ao dizer "comecou".
   */
  atendimentoIniciado: AttendanceInProgress | null;
  /** Quando a copia acima foi guardada (ver copiaVencida). */
  atendimentoGuardadoEm: number | null;
  startAttendance: (attendanceId: string, corpo?: CorpoDoInicio) => Promise<AttendanceInProgress>;
  /**
   * pagamento-pix (adendo 1a0616c): `pagamentoRecebido` e a resposta do "O
   * pagamento foi efetuado?". Sem ela, finaliza como antes (sem corpo).
   * Devolve o payment_status do atendimento.
   */
  finishAttendance: (
    attendanceId: string,
    pagamentoRecebido?: boolean
  ) => Promise<string | null>;
  pauseAttendance: (attendanceId: string) => Promise<void>;
  resumeAttendance: (attendanceId: string) => Promise<AttendanceInProgress>;
  /** deixar-agindo (DEC-539): o produto age, e o profissional fica livre. Sem `minutes`, vale o tempo do cadastro. */
  processAttendance: (attendanceId: string, minutes?: number) => Promise<void>;
  /** Volta ao atendimento para revisar; quem estava em atendimento pausa sozinho. */
  reviewAttendance: (attendanceId: string) => Promise<void>;
  /** Quanto falta a partir de agora, para quem está agindo (DEC-548). */
  changeProcessingTime: (attendanceId: string, minutes: number) => Promise<void>;
  /** Começa o acabamento (DEC-555); quem estava em atendimento pausa sozinho. */
  startFinishing: (attendanceId: string) => Promise<void>;
  /** O servidor disse que este atendimento nao esta mais em curso: a rede local o esquece. */
  esquecerAtendimento: (attendanceId: string) => void;
  markLate: (attendanceId: string) => Promise<void>;
  noShow: (attendanceId: string) => Promise<void>;
  undoLate: (attendanceId: string) => Promise<void>;
  removeFromQueue: (attendanceId: string) => Promise<void>;
  promoteAttendance: (attendanceId: string) => Promise<void>;
  acceptCutRequest: (cutRequestId: string) => Promise<CutRequestResponse>;
  refuseCutRequest: (cutRequestId: string) => Promise<CutRequestResponse>;
  fetchCutRequests: () => Promise<CutRequestResponse[]>;
  reset: () => void;
};

let buscaDoHistorico = 0;

export const useAttendanceStore = create<AttendanceState>((set) => ({
  atendimentoIniciado: null,
  atendimentoGuardadoEm: null,
  professionals: [],
  establishmentData: null,
  history: [],
  isLoading: false,
  error: null,

  fetchQueue: async (establishmentId) => {
    set({ isLoading: true, error: null });

    const { data } = await api.get(
      `/establishment/id/${establishmentId}/professionals-with-queue`
    );

    set({
      establishmentData: data,
      professionals: data.professionals ?? [],
      isLoading: false,
    });
  },

  fetchProfessionalQueue: async (professionalId, establishmentId) => {
    const { data } = await api.get(
      `/client-queue/${professionalId}/queue`,
      { params: { establishmentId } }
    );
    return data;
  },

  addGuestAttendance: async ({ professionalId, establishmentId, serviceItemIds, clientName }) => {
    const { data } = await api.post("/professional-queue/add-quest-attendance", {
      professionalId,
      establishmentId,
      serviceItemIds,
      clientName,
    });
    return data;
  },

  fetchHistory: async (params) => {
    const { data } = await api.get("/attendances", { params });
    set({ history: data });
    return data;
  },

  fetchHistoryPage: async (params, page) => {
    // resposta-velha-troca-a-lista (DEC-488): a pagina 0 comeca uma busca nova. O que chegar de uma
    // busca anterior (outro periodo ou filtro) e descartado, inclusive o erro.
    if (page === 0) buscaDoHistorico += 1;
    const minha = buscaDoHistorico;
    try {
      const { data } = await api.get("/attendances", { params: { ...params, page, size: PAGINA_DO_HISTORICO } });
      if (minha !== buscaDoHistorico) return { hasNext: false, velha: true };
      const items: AttendanceHistoryItem[] = Array.isArray(data) ? data : (data?.items ?? []);
      const hasNext = !Array.isArray(data) && !!data?.hasNext;
      set((s) => ({ history: page === 0 ? items : [...s.history, ...items] }));
      return { hasNext };
    } catch (error) {
      if (minha !== buscaDoHistorico) return { hasNext: false, velha: true };
      throw error;
    }
  },

  startAttendance: async (attendanceId, corpo) => {
    // codigo-de-inicio (DEC-303): sem corpo = cliente sem app, como antes.
    const { data } = corpo
      ? await api.patch(`/attendances/${attendanceId}/start`, corpo)
      : await api.patch(`/attendances/${attendanceId}/start`);
    // NORMALIZA antes de guardar: este payload vai alimentar o card, e o card
    // fala a lingua do snapshot da fila. Guardar cru foi o que deu tela branca.
    set({ atendimentoIniciado: atendimentoDaResposta(data, attendanceId) as any, atendimentoGuardadoEm: Date.now() });
    return data;
  },

  finishAttendance: async (attendanceId, pagamentoRecebido) => {
    const { data } = await api.patch(
      `/attendances/${attendanceId}/finish`,
      pagamentoRecebido === undefined
        ? undefined
        : { payment_received: pagamentoRecebido }
    );
    void medir("finalizou_atendimento", {});
    // Limpa SEMPRE, nao so quando o id casa. Comparar ids dependia de o payload
    // trazer `id` no formato esperado — e quando nao trazia, sobrava um card
    // fantasma na tela depois de finalizar. Terminou um atendimento: a rede
    // local nao serve mais para nada.
    set({ atendimentoIniciado: null });
    // O finish de staging (23:14) nao traz payment_status com este nome: aceita
    // os dois e, sem nenhum, cai na resposta que o app mandou.
    return data?.payment_status ?? data?.paymentStatus ?? (pagamentoRecebido === undefined ? null : pagamentoRecebido ? "PAID" : "PENDING");
  },

  pauseAttendance: async (attendanceId) => {
    const { data } = await api.patch(`/attendances/${attendanceId}/pause`);
    // GRAVA, como `start` e `resume` ja faziam. Sem isto a memoria local ficava
    // com o status congelado em IN_PROGRESS: com o servidor em silencio, o card
    // montava por ela dizendo "ATENDENDO AGORA" e oferecendo "Pausar" para um
    // atendimento JA pausado — e o segundo toque batia num backend que recusa.
    // A memoria so serve para preencher o silencio se ela souber a verdade.
    set((s) => ({
      atendimentoIniciado: atendimentoDaResposta(data, attendanceId, s.atendimentoIniciado as any, "PAUSED") as any,
      atendimentoGuardadoEm: Date.now(),
    }));
    return data;
  },

  resumeAttendance: async (attendanceId) => {
    const { data } = await api.patch(`/attendances/${attendanceId}/resume`);
    set((s) => ({
      atendimentoIniciado: atendimentoDaResposta(data, attendanceId, s.atendimentoIniciado as any, "IN_PROGRESS") as any,
      atendimentoGuardadoEm: Date.now(),
    }));
    return data;
  },

  // Nos dois a copia local sai: quem esta em atendimento muda, e a fila (GET) diz quem e.
  processAttendance: async (attendanceId, minutes) => {
    await api.patch(`/attendances/${attendanceId}/process`, minutes == null ? undefined : { minutes });
    set({ atendimentoIniciado: null });
  },

  reviewAttendance: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/review`);
    set({ atendimentoIniciado: null });
  },

  changeProcessingTime: async (attendanceId, minutes) => {
    await api.patch(`/attendances/${attendanceId}/processing-time`, { minutes });
  },

  startFinishing: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/finishing`);
    set({ atendimentoIniciado: null });
  },

  esquecerAtendimento: (attendanceId) =>
    set((s) => (s.atendimentoIniciado?.id === attendanceId ? { atendimentoIniciado: null } : {})),

  // Cliente nao chegou a tempo (#19): SCHEDULED -> LATE, cai 1 posicao mas
  // continua na fila. Repetir derruba mais; undoLate volta a SCHEDULED.
  markLate: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/late`);
  },

  // "Nao chegou" depois da tolerancia: igual ao atraso no 1o e no 2o; no 3o, multa e sai da fila.
  noShow: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/no-show`);
  },

  undoLate: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/undo-late`);
  },

  removeFromQueue: async (attendanceId) => {
    await api.delete(`/professional-queue/${attendanceId}/remove`);
    set((s) => (s.atendimentoIniciado?.id === attendanceId ? { atendimentoIniciado: null } : {}));
  },

  // S4 (backend 2026-07-18): move o atendimento ao indice 0 e empurra os demais,
  // SEM inicia-lo (fica SCHEDULED). Diferente do "Adiantar", que inicia na hora
  // via /start. No-op no backend se ja for o 1o; a fila ao vivo reflete via WS.
  promoteAttendance: async (attendanceId) => {
    await api.patch(`/attendances/${attendanceId}/promote`);
  },

  // C2 fatia 2 (backend 2026-07-18): o profissional dono decide um pedido de
  // corte PENDING. accept -> nasce Attendance SCHEDULED na cauda (a fila reflete
  // via WS); refuse -> pedido descartado. Ambos 200 CutRequestResponse.
  // UI ligada em 2026-07-22 (modal na fila), apos o desbloqueio do GET.
  acceptCutRequest: async (cutRequestId) => {
    const { data } = await api.patch(`/attendances/cut-requests/${cutRequestId}/accept`);
    void medir("respondeu_solicitacao", { resposta: "aceitou" });
    return data;
  },

  refuseCutRequest: async (cutRequestId) => {
    const { data } = await api.patch(`/attendances/cut-requests/${cutRequestId}/refuse`);
    void medir("respondeu_solicitacao", { resposta: "recusou" });
    return data;
  },

  // C2 (desbloqueio 2026-07-22): pendentes do profissional logado (JWT),
  // createdAt ASC. Fonte da verdade da lista: o WS pessoal (CUT_*) so INVALIDA
  // a query e este GET refaz; o refetch de 30s e o fallback p/ socket caido e
  // o fetch ao abrir recupera o que chegou com o app fechado.
  fetchCutRequests: async () => {
    const { data } = await api.get("/attendances/cut-requests");
    return data;
  },

  reset: () =>
    set({
      atendimentoIniciado: null,
      professionals: [],
      establishmentData: null,
      history: [],
      isLoading: false,
      error: null,
    }),
}));
