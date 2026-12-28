import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { medir } from "@lib/medicao";
import { medirAbertura } from "@lib/passosDaMedicao";
import { api } from "@lib/api";
import { levarSeContaIncompleta } from "@lib/contaIncompleta";
import type { DiaDeExpediente } from "@lib/expediente";
import type { LocationStatus } from "@lib/pontoNoMapa";
import type { NaoRealizados } from "@lib/relatorioDasLojas";
import { paramsDaPosicao } from "@lib/posicaoNaLista";

const STORAGE_KEY = "vupth_establishment";

type Establishment = {
  id: string;
  name: string;
  service_type: string;
  status: string;
  open_status: string;
  owner_id: string;
  phone?: string | null;
  instagram?: string | null;
  /** Foto da loja (Andre, 26/09). Nula sem foto. */
  url_image?: string | null;
  opening_time?: string | null;
  closing_time?: string | null;
  /**
   * Endereco PRINCIPAL embutido (backend BUG4: /mine e o detalhe mandam
   * `address`; a store dropava). Fallback do checklist quando o GET rico falha.
   */
  address?: EstablishmentAddress | null;
  created_at?: string;
  message?: string;
  /** faixa-cpf-pendente (DEC-273, BAK 94ba79d6): a loja aparece para os clientes? */
  available?: boolean;
  /** Por que nao aparece: hoje so "CPF_PENDING" (dono sem CPF depois do prazo). */
  hidden_reason?: string | null;
};

// Campos editaveis via PATCH /establishment/{id}/general-infos.
type GeneralInfosChanges = {
  name?: string;
  phone?: string;
  instagram?: string;
  opening_time?: string;
  closing_time?: string;
};

export type EstablishmentSearchResult = {
  id: string;
  services: string[];
  name: string;
  urlImage: string | null;
  ownerId: string;
  open_status: string;
  status: string;
};

/** Convite por e-mail para quem ainda nao tem conta (convite-sem-conta, BAK 0774ad2). */
export type EmailInvitation = {
  id: string;
  establishmentId: string;
  email: string;
  status: string;
  createdAt: string;
  convertedAt: string | null;
  affiliationId: string | null;
};

/**
 * INVITATION_SENT: o e-mail ja e de profissional — `affiliation` e o convite comum.
 * WAITING_ACCOUNT: a pessoa recebe o e-mail — `emailInvitation` espera a conta.
 */
export type EmailInviteResult = {
  outcome: "INVITATION_SENT" | "WAITING_ACCOUNT";
  affiliation: unknown | null;
  emailInvitation: EmailInvitation | null;
};

export type EstablishmentAddress = {
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  /** Ja virou ponto no mapa? (loja-sem-coordenada, BAK d215d5a). Opcional. */
  locationStatus?: LocationStatus;
  /** O id que o PATCH do endereco recebe — so quando o backend o expoe. */
  addressId?: string;
};

// Detalhe rico do estabelecimento (GET /establishment/id/{id}) — usado na tela
// de detalhe que o profissional ve antes de solicitar vinculacao (feedback #3).
export type EstablishmentDetail = {
  id: string;
  name: string;
  service_type: string;
  open_status: string;
  url_image: string | null;
  phone: string | null;
  instagram: string | null;
  opening_time: string | null;
  closing_time: string | null;
  address: EstablishmentAddress | null;
};

// Item da busca de profissionais (#6) — GET /professional?name=&specialty=.
export type ProfessionalSearchResult = {
  id: string;
  name: string | null;
  specialty: string | null;
  nickname: string | null;
  is_available: boolean | null;
};

// Relatorio agregado do establishment (#4) — GET /establishment/{id}/reports.
export type EstablishmentReport = {
  totalAttendances: number;
  totalRevenue: number;
  avgDurationMinutes: number;
  topService: string | null;
  topProfessional: string | null;
  professionals: {
    id: string;
    name: string;
    revenue: number;
    attendances: number;
    netRevenue?: number | null;
  }[];
  /** Receita sem as Taxas Vupth. Ausente em backend antigo. */
  netRevenue?: number | null;
  /** Atendimentos de servico sem divisao — ficam fora do netRevenue. */
  attendancesWithoutSplit?: number;
  /** Expediente por dia (contrato de 03/10). Ausente em backend antigo. */
  workdays?: DiaDeExpediente[];
  /** relatorio-sem-multa (Backend 0112396): so a contagem; a multa e do app. */
  notRealized?: NaoRealizados | null;
  finishedLate?: number | null;
};

type ProfessionalResponse = {
  id: string;
  name: string;
  specialty: string | null;
  establishment_id: string;
  establishment_name: string;
  is_available: boolean;
  message: string;
};

type ServiceItemResponse = {
  id: string;
  serviceItemType: string;
  customName: string;
  price: number;
  estimatedMinutes: number;
};

function normalizeEstablishment(data: any): Establishment {
  return {
    id: data.id,
    name: data.name,
    service_type: data.service_type ?? data.serviceType ?? "",
    status: data.status ?? "ACTIVE",
    open_status: data.open_status ?? data.openStatus ?? "CLOSED",
    owner_id: data.owner_id ?? data.ownerId ?? "",
    phone: data.phone ?? null,
    instagram: data.instagram ?? null,
    url_image: data.url_image ?? data.urlImage ?? null,
    opening_time: data.opening_time ?? data.openingTime ?? null,
    closing_time: data.closing_time ?? data.closingTime ?? null,
    address: normalizeAddress(data.address),
    created_at: data.created_at ?? data.createdAt,
    message: data.message,
    available: typeof data.available === "boolean" ? data.available : undefined,
    hidden_reason: data.hidden_reason ?? data.hiddenReason ?? null,
  };
}

function normalizeAddress(a: any): EstablishmentAddress | null {
  if (!a) return null;
  return {
    street: a.street ?? null,
    number: a.number ?? null,
    complement: a.complement ?? null,
    neighborhood: a.neighborhood ?? null,
    city: a.city ?? null,
    state: a.state ?? null,
    zipCode: a.zipCode ?? a.zip_code ?? null,
    // Opcionais: so entram quando o backend manda (o toEqual dos antigos segue).
    ...(a.locationStatus ? { locationStatus: a.locationStatus } : {}),
    ...(a.addressId ? { addressId: a.addressId } : {}),
  };
}

function normalizeEstablishmentDetail(data: any): EstablishmentDetail {
  return {
    id: data.id,
    name: data.name,
    service_type: data.service_type ?? data.serviceType ?? "",
    open_status: data.open_status ?? data.openStatus ?? "CLOSED",
    url_image: data.url_image ?? data.urlImage ?? null,
    phone: data.phone ?? null,
    instagram: data.instagram ?? null,
    opening_time: data.opening_time ?? data.openingTime ?? null,
    closing_time: data.closing_time ?? data.closingTime ?? null,
    address: normalizeAddress(data.address),
  };
}

async function persistEstablishment(establishment: Establishment) {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(establishment));
}

type EstablishmentState = {
  establishment: Establishment | null;
  /** Todas as lojas do dono (multi-loja-do-dono); `establishment` e a ativa. */
  lojas: Establishment[];
  isLoading: boolean;
  error: string | null;

  quickCreate: (name: string, serviceType: string) => Promise<void>;
  updateOpenStatus: (id: string, status: string) => Promise<void>;
  restoreEstablishment: () => Promise<void>;
  fetchMine: () => Promise<void>;
  /** Troca a loja ativa entre as do dono. */
  selecionarLoja: (id: string) => Promise<void>;
  quickCreateProfessional: (
    name: string,
    establishmentId: string,
    specialty?: string
  ) => Promise<ProfessionalResponse>;
  addServiceItem: (
    establishmentId: string,
    serviceItemType: string,
    customName: string,
    split: { price: number; pro_receives: number; base_price: number },
    estimatedMinutes?: number
  ) => Promise<ServiceItemResponse>;
  addAddress: (
    establishmentId: string,
    address: {
      street: string;
      number: string;
      complement?: string;
      neighborhood: string;
      city: string;
      state: string;
      zipCode: string;
      /** Posicao do aparelho ("Usar minha localizacao"); os dois juntos ou nenhum. */
      latitude?: number;
      longitude?: number;
    }
  ) => Promise<any>;
  /** Corrige o endereco ja salvo (PATCH): so os campos que mudaram. */
  updateAddress: (
    establishmentId: string,
    addressId: string,
    changes: Partial<{
      street: string;
      number: string;
      complement: string;
      neighborhood: string;
      city: string;
      state: string;
      zipCode: string;
      latitude: number;
      longitude: number;
    }>
  ) => Promise<any>;
  searchByName: (name: string) => Promise<EstablishmentSearchResult[]>;
  /** listPosition: posicao da loja na lista de busca (DEC-176), so quando veio dela. */
  fetchEstablishmentById: (id: string, listPosition?: number) => Promise<EstablishmentDetail>;
  searchProfessionals: (name?: string, specialty?: string) => Promise<ProfessionalSearchResult[]>;
  inviteProfessional: (establishmentId: string, professionalId: string) => Promise<void>;
  inviteByEmail: (establishmentId: string, email: string) => Promise<EmailInviteResult>;
  fetchEmailInvitations: (establishmentId: string) => Promise<EmailInvitation[]>;
  cancelEmailInvitation: (invitationId: string) => Promise<void>;
  fetchReport: (id: string, dateFrom?: string, dateTo?: string) => Promise<EstablishmentReport>;
  removeProfessional: (establishmentId: string, professionalId: string) => Promise<void>;
  deleteEstablishment: (id: string, currentPassword: string) => Promise<void>;
  updateGeneralInfos: (id: string, changes: GeneralInfosChanges) => Promise<void>;
  /** A foto ja subiu: a loja atual e a lista de lojas mostram a mesma. */
  mudarFotoDaLoja: (uri: string | null) => void;
  reset: () => void;
};

// O Menu lista as lojas do dono por aqui: mudou a atual, muda a copia da lista.
const trocarNaLista = (lojas: Establishment[], loja: Establishment) =>
  lojas.map((l) => (l.id === loja.id ? loja : l));

export const useEstablishmentStore = create<EstablishmentState>((set, get) => ({
  establishment: null,
  lojas: [],
  isLoading: false,
  error: null,

  quickCreate: async (name, serviceType) => {
    set({ isLoading: true, error: null });

    const { data } = await api.post("/establishment/quick-create", {
      name,
      serviceType,
    });
    // A segunda loja nao e um perfil novo.
    if (!get().establishment && get().lojas.length === 0) void medir("criou_o_perfil", { tipo: "loja" });

    const establishment = normalizeEstablishment(data);
    await persistEstablishment(establishment);
    // A nova vira a ativa; as outras do dono ficam na lista.
    set((st) => ({
      establishment,
      lojas: [...st.lojas.filter((l) => l.id !== establishment.id), establishment],
      isLoading: false,
    }));
  },

  updateOpenStatus: async (id, status) => {
    // Reabrir depois da pausa nao e abrir a loja.
    const abrindo = status === "OPEN" && get().establishment?.open_status !== "TEMPORARILY_CLOSED";
    set({ isLoading: true, error: null });

    let data;
    try {
      ({ data } = await api.patch(`/establishment/${id}/open-status`, {
        openStatus: status,
      }));
    } catch (error) {
      set({ isLoading: false });
      if (abrindo) medirAbertura(error);
      levarSeContaIncompleta(error);
      throw error;
    }
    if (abrindo) medirAbertura();

    const establishment = normalizeEstablishment(data);
    await persistEstablishment(establishment);
    set((st) => ({
      establishment,
      lojas: trocarNaLista(st.lojas, establishment),
      isLoading: false,
    }));
  },

  restoreEstablishment: async () => {
    const stored = await SecureStore.getItemAsync(STORAGE_KEY);
    if (stored) {
      set({ establishment: normalizeEstablishment(JSON.parse(stored)) });
    }
  },

  fetchMine: async () => {
    const { data } = await api.get("/establishment/mine");
    if (Array.isArray(data) && data.length > 0) {
      const lojas = data.map(normalizeEstablishment);
      // Mantem a loja que o dono ja estava usando, se ela ainda for dele.
      const atual = useEstablishmentStore.getState().establishment;
      const establishment = lojas.find((l) => l.id === atual?.id) ?? lojas[0];
      await persistEstablishment(establishment);
      set({ establishment, lojas });
    }
  },

  selecionarLoja: async (id) => {
    const establishment = useEstablishmentStore.getState().lojas.find((l) => l.id === id);
    if (!establishment) return;
    await persistEstablishment(establishment);
    set({ establishment });
  },

  quickCreateProfessional: async (name, establishmentId, specialty?) => {
    const { data } = await api.post("/professional/quick-create", {
      name,
      establishmentId,
      specialty,
    });
    void medir("criou_o_perfil", { tipo: "profissional" });
    void medir("entrou_na_loja", { caminho: "loja_propria" });

    return data;
  },

  addServiceItem: async (establishmentId, serviceItemType, customName, split, estimatedMinutes) => {
    const { data } = await api.post(
      `/establishment/${establishmentId}/service-items`,
      { serviceItemType, customName, ...split, ...(estimatedMinutes ? { estimatedMinutes } : {}) }
    );

    return data;
  },

  addAddress: async (establishmentId, address) => {
    const { data } = await api.post(
      `/establishments/${establishmentId}/addresses`,
      address
    );
    return data;
  },

  updateAddress: async (establishmentId, addressId, changes) => {
    const { data } = await api.patch(
      `/establishments/${establishmentId}/addresses/${addressId}`,
      changes
    );
    return data;
  },

  searchByName: async (name) => {
    const params = name.trim() ? { name } : {};
    const { data } = await api.get("/establishment", { params });
    return data;
  },

  fetchEstablishmentById: async (id, listPosition) => {
    const params = paramsDaPosicao(listPosition);
    const { data } = await api.get(`/establishment/id/${id}`, params ? { params } : undefined);
    return normalizeEstablishmentDetail(data);
  },

  searchProfessionals: async (name, specialty) => {
    const params: Record<string, string> = {};
    if (name?.trim()) params.name = name.trim();
    if (specialty?.trim()) params.specialty = specialty.trim();
    const { data } = await api.get("/professional", { params });
    return data;
  },

  inviteProfessional: async (establishmentId, professionalId) => {
    await api.post(`/establishment/${establishmentId}/affiliations`, {
      professionalId,
    });
  },

  inviteByEmail: async (establishmentId, email) => {
    const { data } = await api.post(`/establishment/${establishmentId}/email-invitations`, {
      email: email.trim(),
    });
    return data;
  },

  fetchEmailInvitations: async (establishmentId) => {
    const { data } = await api.get(`/establishment/${establishmentId}/email-invitations`);
    return Array.isArray(data) ? data : [];
  },

  cancelEmailInvitation: async (invitationId) => {
    await api.delete(`/email-invitations/${invitationId}`);
  },

  fetchReport: async (id, dateFrom, dateTo) => {
    const params: Record<string, string> = {};
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    const { data } = await api.get(`/establishment/${id}/reports`, { params });
    return data;
  },

  // desativar-conta (c0f5b17, item 5): so o dono, com a senha. No backend a
  // loja vira "Loja removida" (o historico fica); aqui ela sai do aparelho.
  deleteEstablishment: async (id, currentPassword) => {
    await api.delete(`/establishment/${id}`, { data: { current_password: currentPassword } });
    SecureStore.deleteItemAsync(STORAGE_KEY);
    set({ establishment: null, lojas: [], isLoading: false, error: null });
  },

  removeProfessional: async (establishmentId, professionalId) => {
    await api.delete(
      `/establishment/${establishmentId}/professionals/${professionalId}`
    );
  },

  updateGeneralInfos: async (id, changes) => {
    // PATCH /establishment/{id}/general-infos — backend so aceita campos
    // conhecidos (ignoreUnknown=false); enviamos apenas o que muda.
    const { data } = await api.patch(`/establishment/${id}/general-infos`, changes);
    set((state) => {
      const merged = normalizeEstablishment({
        ...(state.establishment ?? {}),
        ...data,
      });
      persistEstablishment(merged);
      return { establishment: merged, lojas: trocarNaLista(state.lojas, merged) };
    });
  },

  mudarFotoDaLoja: (uri) =>
    set((state) => {
      if (!state.establishment) return {};
      const loja = { ...state.establishment, url_image: uri };
      persistEstablishment(loja);
      return { establishment: loja, lojas: trocarNaLista(state.lojas, loja) };
    }),

  reset: () => {
    SecureStore.deleteItemAsync(STORAGE_KEY);
    set({ establishment: null, lojas: [], isLoading: false, error: null });
  },
}));
