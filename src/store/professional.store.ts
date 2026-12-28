import type { corpoDeHoje } from "@lib/abrirHoje";
import type { Calculo } from "@lib/bonificacao";
import type { NaoRealizados } from "@lib/relatorioDasLojas";
import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { medir } from "@lib/medicao";
import { anotarConviteAceito, medirComeco, medirVinculo } from "@lib/passosDaMedicao";
import { api } from "@lib/api";
import { levarSeContaIncompleta } from "@lib/contaIncompleta";
import type { DiaDeExpediente } from "@lib/expediente";

const STORAGE_KEY = "vupth_professional";

type Professional = {
  id: string;
  name: string;
  // opcional no tipo (respostas cruas podem nao trazer); normalizeProfessional
  // sempre popula (null se ausente), entao em runtime esta sempre presente.
  nickname?: string | null;
  specialty: string | null;
  establishment_id: string | null;
  establishment_name: string | null;
  /** S42 (Backend 01c785e): a loja do profissional. DEACTIVATED = o dono desativou a conta; null sem loja. */
  establishment_status?: "ACTIVE" | "DEACTIVATED" | null;
  is_available: boolean;
  /**
   * S1 fatia 1 (backend, verificado no codigo 2026-07-22): WORKING (trabalhando),
   * ON_BREAK (intervalo) ou OFF (indisponivel). Vem no DTO do /me (`work_status`).
   */
  work_status?: "WORKING" | "ON_BREAK" | "OFF" | null;
  /**
   * S1 fatia 3 (backend 2026-07-23): "fechar fila". false = fila fechada p/
   * clientes novos (drenando — quem ja esta segue). Vem no DTO do /me
   * (`accepting_new`). Ausente => tratamos como true (aceitando).
   */
  accepting_new?: boolean | null;
  /** "Liberar agenda" (DEC-458 e 473). null = Backend sem o campo: vale o `accepting_new`. */
  /** Fila ou so agenda (backend 8e6c00f). Ausente = fila. */
  operation_mode?: "QUEUE" | "AGENDA_ONLY";
  /** O cliente ve a posicao dele na fila (Backend 35d57c0). Ausente = true. */
  show_position?: boolean;
  /** Telefone que o cliente ve (Backend 02dd5ef). null = nao expoe. */
  contact_phone?: string | null;
  /** Instagram que o cliente ve (DEC-405, BAK-14). null = nao mostra. */
  instagram?: string | null;
  /** CPF MASCARADO pelo Backend (***.456.789-**) ou null; so o proprio le (campo-cpf-no-perfil, DEC-164). */
  cpf?: string | null;
  /**
   * avaliacao-no-resumo (Andre, 18/10): a nota do proprio profissional no resumo
   * do Perfil. Hoje so o professionals-with-queue traz; o /me ainda nao (pedido em
   * Solicitadas). Opcional: sem o campo, o resumo nao mostra a linha.
   */
  rating_average?: number | null;
  rating_count?: number | null;
  message: string;
};

type ServiceItem = {
  id: string;
  serviceItemType: string;
  customName: string;
  price: number;
  estimatedMinutes: number;
  /** Quanto do tempo ocupa o profissional (DEC-540); null = servico comum, ocupa tudo. */
  application_minutes?: number | null;
  /** A parte final que tambem o ocupa (DEC-555); null = sem acabamento. */
  finishing_minutes?: number | null;
  /** Divisao gravada (contrato de 18/09). Nulos = servico legado, sem divisao. */
  pro_receives?: number | null;
  base_price?: number | null;
};

/** Divisao do preco enviada no cadastro/edicao (ver src/lib/split.ts). */
export type SplitDoPreco = { price: number; pro_receives: number; base_price: number };

export type ProfessionalReport = {
  totalAttendances: number;
  totalRevenue: number;
  avgDurationMinutes: number;
  topService: string | null;
  /** O que o profissional recebeu, sem as Taxas Vupth. Ausente em backend antigo. */
  netRevenue?: number | null;
  /** Atendimentos de servico sem divisao — ficam fora do netRevenue. */
  attendancesWithoutSplit?: number;
  /** Expediente por dia (contrato de 03/10). Ausente em backend antigo. */
  workdays?: DiaDeExpediente[];
  /** relatorio-sem-multa (Backend 0112396): so a contagem; a multa e do app. */
  notRealized?: NaoRealizados | null;
  finishedLate?: number | null;
  /**
   * relatorio-com-pendencias (Backend de0af2e, DEC-109): o que recebe, as taxas e
   * a divida do pagamento por fora, no periodo e por corte. Sem multa nem lucro
   * do app. Ausente em backend antigo.
   */
  receives_total?: number | null;
  fees_total?: number | null;
  pending_debt_total?: number | null;
  pending_debt_simulated_total?: number | null;
  cuts?: CorteDoRelatorio[] | null;
  /** valor-mostrado-e-o-da-rota (DEC-479): a conta de todos os concluidos do periodo, pronta. */
  parcels_total?: ParcelasDoServidor | null;
  /** DEC-531: a mesma conta, so dos recebidos; e quantos o cliente ainda deve, com o valor. */
  parcels_paid_total?: ParcelasDoServidor | null;
  paymentPendingCount?: number | null;
  paymentPendingValue?: number | null;
  /** DEC-127: os saldos compensados do periodo (a receber do app, a pagar ao app, o liquido). */
  to_receive_total?: number | null;
  to_pay_total?: number | null;
  net_total?: number | null;
};

/** As parcelas de um atendimento, ou do periodo, calculadas pelo servidor (DEC-479, contrato de 24/12). */
export type ParcelasDoServidor = {
  client_total: number;
  receives: number;
  gateway_fee: number;
  app_fee: number;
  rounding_fee: number;
  /** O preco inteiro dos servicos de preco antigo: a parte do profissional nao foi guardada. */
  without_split_value: number;
  without_split_count: number;
  penalty: number;
  fit_in_extra: number;
  discount: number;
};

/** Para quem vai cada parcela (Backend 91da259). */
export type DestinoDaParcela = "professional" | "gateway" | "app";

/** relatorio-explica-valores (DEC-166, BAK 91da259): a composicao de cada corte. Corte antigo vem sem gateway_fee/app_fee. */
export type ComposicaoDoCorte = {
  service?: number | null;
  gateway_fee?: number | null;
  app_fee?: number | null;
  penalty?: number | null;
  /** O que o cliente paga. */
  total?: number | null;
  /** false = modo teste (taxas nao cobradas); true = passou pelo gateway. */
  charged?: boolean | null;
  goes_to?: Partial<Record<"service" | "gateway_fee" | "app_fee" | "penalty", DestinoDaParcela>> | null;
  /** BAK-10: as taxas separadas. Servico legado nao traz. */
  app_percent_fee?: number | null;
  rounding_fee?: number | null;
  gateway_fee_simulated?: number | null;
  /** false = taxas riscadas: o profissional nao paga. */
  fees_active?: boolean | null;
  /** encaixe (DEC-136/190): o adicional em duas linhas, metade dele e metade do app; nulo sem encaixe. */
  fit_in_extra?: number | null;
  fit_in_professional?: number | null;
  fit_in_app?: number | null;
};

export type CorteDoRelatorio = {
  /** DEC-479: as parcelas prontas. Ausente em backend antigo. */
  parcels?: ParcelasDoServidor | null;
  attendance_id: string;
  finished_at?: string | null;
  total_value?: number | null;
  /** Nulos em servico legado (sem divisao congelada). */
  receives?: number | null;
  fees?: number | null;
  pending_debt?: number | null;
  pending_debt_simulated?: number | null;
  /** DEC-127: o calculo do corte, com a flag PAGAMENTO COM DESCONTO (discounted). */
  breakdown?: Calculo | null;
  /** DEC-166: o que o cliente pagou, parcela a parcela, e para quem vai. */
  composition?: ComposicaoDoCorte | null;
  /** BAK b4be2cb: o profissional declarou o recebimento e o cliente ainda nao confirmou. */
  payment_declared?: boolean | null;
  /** DEC-531: false = o cliente ainda deve ("Nao recebi" ou Pix do app nao pago). Ausente em backend antigo. */
  received?: boolean | null;
  /** O cliente contestou o pagamento declarado. */
  payment_contested?: boolean | null;
};

type ProfessionalState = {
  professional: Professional | null;
  myServices: ServiceItem[];
  isLoading: boolean;
  error: string | null;

  register: (name: string, specialty?: string) => Promise<void>;
  affiliate: (establishmentId: string) => Promise<void>;
  switchEstablishment: (newEstablishmentId: string) => Promise<void>;
  leaveEstablishment: () => Promise<void>;
  requestAffiliation: (establishmentId: string) => Promise<void>;
  cancelAffiliation: (affiliationId: string) => Promise<void>;
  fetchMyAffiliations: () => Promise<any[]>;
  acceptAffiliation: (affiliationId: string) => Promise<void>;
  rejectAffiliation: (affiliationId: string) => Promise<void>;
  setProfessional: (data: Professional) => Promise<void>;
  addMyServiceItem: (
    serviceItemType: string,
    customName: string,
    split: SplitDoPreco,
    estimatedMinutes?: number,
    tempos?: { aplicacao: number | null; acabamento: number }
  ) => Promise<any>;
  updateMyProfile: (changes: { name?: string; specialty?: string }) => Promise<void>;
  updateMyStatus: (status: "WORKING" | "ON_BREAK" | "OFF") => Promise<void>;
  setOperationMode: (mode: "QUEUE" | "AGENDA_ONLY") => Promise<void>;
  setAcceptingNew: (value: boolean) => Promise<void>;
  /** Abrir hoje num dia fechado (DEC-476): horario, refeicoes e "Trabalhando" numa chamada so. */
  abrirHoje: (corpo: ReturnType<typeof corpoDeHoje>) => Promise<void>;
  setShowPosition: (value: boolean) => Promise<void>;
  setContactPhone: (phone: string) => Promise<void>;
  setInstagram: (instagram: string) => Promise<void>;
  setCpf: (cpf: string) => Promise<void>;
  updateNickname: (nickname: string) => Promise<void>;
  updateMyServiceItem: (
    itemId: string,
    changes: {
      customName?: string;
      estimatedMinutes?: number;
      application_minutes?: number;
      finishing_minutes?: number;
      clear_application_minutes?: true;
    } & Partial<SplitDoPreco>
  ) => Promise<void>;
  removeMyServiceItem: (itemId: string) => Promise<void>;
  fetchMyServices: () => Promise<void>;
  fetchMyReport: (dateFrom?: string, dateTo?: string) => Promise<ProfessionalReport>;
  fetchMe: () => Promise<void>;
  restoreProfessional: () => Promise<void>;
  reset: () => void;
};

export function normalizeProfessional(data: any): Professional {
  return {
    id: data.id,
    name: data.name,
    // tolera variacoes de nome do campo vindas do backend (nickname/nickName/nick_name)
    nickname: data.nickname ?? data.nickName ?? data.nick_name ?? null,
    specialty: data.specialty ?? null,
    establishment_id: data.establishment_id ?? data.establishmentId ?? null,
    establishment_name: data.establishment_name ?? data.establishmentName ?? null,
    establishment_status: data.establishment_status ?? data.establishmentStatus ?? null,
    is_available: data.is_available ?? data.isAvailable ?? true,
    work_status: data.work_status ?? data.workStatus ?? null,
    accepting_new: data.accepting_new ?? data.acceptingNew ?? null,
    operation_mode: data.operation_mode ?? data.operationMode ?? "QUEUE",
    show_position: data.show_position ?? data.showPosition ?? true,
    contact_phone: data.contact_phone ?? data.contactPhone ?? null,
    instagram: data.instagram ?? null,
    cpf: data.cpf ?? null,
    rating_average: data.rating_average ?? data.ratingAverage ?? null,
    rating_count: data.rating_count ?? data.ratingCount ?? null,
    message: data.message ?? "",
  };
}

async function persistProfessional(professional: Professional) {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(professional));
}

export const useProfessionalStore = create<ProfessionalState>((set, get) => ({
  professional: null,
  myServices: [],
  isLoading: false,
  error: null,

  register: async (name, specialty?) => {
    set({ isLoading: true, error: null });

    const { data } = await api.post("/professional/register", {
      name,
      specialty,
    });
    void medir("criou_o_perfil", { tipo: "profissional" });

    const professional = normalizeProfessional(data);
    await persistProfessional(professional);
    set({ professional, isLoading: false });
  },

  setProfessional: async (data) => {
    const professional = normalizeProfessional(data);
    await persistProfessional(professional);
    set({ professional });
  },

  affiliate: async (establishmentId) => {
    set({ isLoading: true, error: null });

    const { data } = await api.post("/professional/affiliate", {
      establishmentId,
    });
    void medir("entrou_na_loja", { caminho: "loja_propria" });

    const professional = normalizeProfessional(data);
    await persistProfessional(professional);
    set({ professional, isLoading: false });
  },

  switchEstablishment: async (newEstablishmentId) => {
    await api.delete("/professional/me/establishment");
    const { data } = await api.post("/professional/affiliate", {
      establishmentId: newEstablishmentId,
    });
    void medir("entrou_na_loja", { caminho: "loja_propria" });
    const professional = normalizeProfessional(data);
    await persistProfessional(professional);
    set({ professional });
  },

  leaveEstablishment: async () => {
    await api.delete("/professional/me/establishment");
    // O servidor ja tirou o vinculo: se a releitura falhar, a tela nao pode dizer que ele continua.
    set((s) => ({
      myServices: [],
      professional: s.professional
        ? { ...s.professional, establishment_id: null, establishment_name: null, establishment_status: null }
        : null,
    }));
    await get().fetchMe().catch(() => {});
  },

  requestAffiliation: async (establishmentId) => {
    await api.post("/professional/me/affiliations", {
      establishmentId,
    });
  },

  cancelAffiliation: async (affiliationId) => {
    await api.delete(`/affiliations/${affiliationId}`);
  },

  fetchMyAffiliations: async () => {
    const { data } = await api.get("/professional/me/affiliations");
    return data;
  },

  acceptAffiliation: async (affiliationId) => {
    // Convite do owner (type INVITATION) — aceitar vincula o profissional.
    await api.patch(`/affiliations/${affiliationId}/accept`);
    anotarConviteAceito();
    // Ja aceito: a releitura que falha nao vira "nao foi possivel aceitar".
    await get().fetchMe().catch(() => {});
  },

  rejectAffiliation: async (affiliationId) => {
    await api.patch(`/affiliations/${affiliationId}/reject`);
  },

  addMyServiceItem: async (serviceItemType, customName, split, estimatedMinutes, tempos) => {
    const prof = get().professional;
    if (!prof) throw new Error("Professional not found");

    const { data } = await api.post(
      `/professional-queue/${prof.id}/add-service-items`,
      {
        serviceItemType,
        customName,
        ...split,
        ...(estimatedMinutes ? { estimatedMinutes } : {}),
        ...(tempos?.aplicacao ? { application_minutes: tempos.aplicacao } : {}),
        ...(tempos?.aplicacao && tempos.acabamento ? { finishing_minutes: tempos.acabamento } : {}),
      }
    );
    void medir("cadastrou_servico", { primeiro: get().myServices.length === 0 ? "sim" : "nao" });
    return data;
  },

  updateMyProfile: async (changes) => {
    // PATCH /professional/me — name (=firstName) e/ou specialty, ambos opcionais.
    await api.patch("/professional/me", changes);
    await get().fetchMe();
  },

  // S1 fatia 1: o profissional muda o proprio status de trabalho. Gates do
  // backend: 422 PROFESSIONAL_HAS_NO_SERVICE (entrar em expediente sem servico)
  // e 409 PROFESSIONAL_HAS_ACTIVE_ATTENDANCES (ficar OFF com fila/atendimento).
  // O fetchMe re-le o work_status do DTO do /me.
  updateMyStatus: async (status) => {
    try {
      await api.patch("/professional/me/status", { status });
    } catch (error) {
      levarSeContaIncompleta(error);
      throw error;
    }
    if (status === "WORKING") medirComeco(get().professional, "nao");
    await get().fetchMe();
  },

  // S1 fatia 3: "fechar fila" (value=false) / reabrir (value=true). Drena — quem
  // ja esta segue; ao terminar o ultimo o backend poe OFF sozinho (e a loja
  // fecha se for o ultimo). O fetchMe re-le accepting_new + work_status do /me.
  // Modo por profissional (8e6c00f): so troca antes do 1o cliente do dia; depois
  // o backend responde 409 OPERATION_MODE_LOCKED e o erro sobe para a tela.
  setOperationMode: async (mode) => {
    await api.patch("/professional/me/operation-mode", { mode });
    await get().fetchMe();
  },

  setAcceptingNew: async (value) => {
    await api.patch("/professional/me/accepting-new", { value });
    await get().fetchMe();
  },

  // As travas de "Trabalhando" (termos, conta, servico) valem aqui tambem.
  abrirHoje: async (corpo) => {
    try {
      await api.post("/professional/me/hours/today", corpo);
    } catch (error) {
      levarSeContaIncompleta(error);
      throw error;
    }
    medirComeco(get().professional, "sim");
    await get().fetchMe();
  },

  // expor-posicao (decisao de 05/09, Backend 35d57c0): esconder a posicao do
  // cliente na fila e a escolha ativa — o padrao e mostrar.
  setShowPosition: async (value) => {
    await api.patch("/professional/me", { show_position: value });
    await get().fetchMe();
  },

  // telefone-de-contato (Backend 02dd5ef): em branco = o cliente nao ve
  // telefone. O backend e a fonte da verdade — re-le no /me.
  setContactPhone: async (phone) => {
    await api.patch("/professional/me", { contact_phone: phone.trim() });
    await get().fetchMe();
  },

  // instagram-do-profissional (DEC-405, contrato BAK-14): em branco apaga. Re-le no /me.
  setInstagram: async (instagram) => {
    await api.patch("/professional/me", { instagram: instagram.trim() });
    await get().fetchMe();
  },

  // campo-cpf-no-perfil (DEC-164, Backend 93c088e): opcional. PATCH com cpf poe ou troca; ""
  // apaga. 422 CPF_INVALID sobe para a tela. O CPF nunca vai a log: so o corpo da chamada.
  setCpf: async (cpf) => {
    await api.patch("/professional/me", { cpf: cpf.trim() });
    await get().fetchMe();
  },

  updateNickname: async (nickname) => {
    // Apelido e identidade do usuario (BaseUser), escrito so via /profile/general-infos
    // (#16). String vazia limpa o apelido.
    // O `fetchMe` sozinho ja basta desde 2026-07-20: o backend passou a projetar
    // o nickname no GET /professional/me (BUG3/BUG10 fechado). A mitigacao que
    // reescrevia o valor no estado local foi REMOVIDA a pedido deles — manter
    // mascararia uma eventual regressao da projecao.
    await api.patch("/profile/general-infos", { nickname });
    await get().fetchMe();
  },

  updateMyServiceItem: async (itemId, changes) => {
    const prof = get().professional;
    if (!prof) throw new Error("Professional not found");

    await api.patch(
      `/professional-queue/${prof.id}/service-items/${itemId}`,
      changes
    );
    await get().fetchMyServices();
  },

  removeMyServiceItem: async (itemId) => {
    const prof = get().professional;
    if (!prof) throw new Error("Professional not found");

    await api.delete(`/professional-queue/${prof.id}/service-items/${itemId}`);
    await get().fetchMyServices();
  },

  fetchMe: async () => {
    const { data } = await api.get("/professional/me");
    const professional = normalizeProfessional(data);
    medirVinculo(get().professional, professional);
    await persistProfessional(professional);
    set({ professional });
  },

  fetchMyServices: async () => {
    const prof = get().professional;
    if (!prof) return;

    const { data } = await api.get(`/professional/${prof.id}/service-items`);
    set({ myServices: data });
  },

  fetchMyReport: async (dateFrom, dateTo) => {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    const { data } = await api.get("/professional/me/reports", { params });
    return data;
  },

  /**
   * Restaura o perfil profissional no boot.
   *
   * ⚠️ O CACHE LOCAL NAO PODE SER A UNICA FONTE. Antes isto so lia o
   * `SecureStore`; se nao houvesse nada gravado, o `professional` ficava nulo,
   * o `establishmentId` da tela da Fila ficava indefinido e o app dizia
   * **"Para receber clientes, voce precisa estar vinculado a um
   * estabelecimento"** — pra alguem que ESTA vinculado, e ainda mandava
   * vincular de novo.
   *
   * Isso acontece em toda sessao que nao herdou o cache: aparelho novo,
   * reinstalacao, dados limpos, ou o app na web em outro navegador. Ninguem
   * chamava `fetchMe` nem no boot nem no login — o dado so existia por
   * acidente, de uma sessao anterior.
   *
   * Agora o cache serve pra PINTAR RAPIDO, e a API e quem tem a palavra final.
   */
  restoreProfessional: async () => {
    const stored = await SecureStore.getItemAsync(STORAGE_KEY);
    if (stored) {
      set({ professional: normalizeProfessional(JSON.parse(stored)) });
    }

    // Sem cache, so a API sabe. Falha em silencio de proposito: sem rede o app
    // segue com o que tinha, e quem nao tinha nada ja veria a mesma tela.
    if (!stored) {
      try {
        await get().fetchMe();
      } catch {
        /* offline ou sem perfil profissional — o app trata como antes */
      }
    }
  },

  reset: () => {
    SecureStore.deleteItemAsync(STORAGE_KEY);
    set({ professional: null, myServices: [], isLoading: false, error: null });
  },
}));
