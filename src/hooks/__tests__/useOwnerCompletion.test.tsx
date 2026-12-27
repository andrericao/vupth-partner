import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { useOwnerCompletion } from "../useOwnerCompletion";
import { api } from "@lib/api";
import { useEstablishmentStore } from "@store/establishment.store";

// faltas-de-teste-da-varredura (DEC-481): o detalhe da loja, que vem do servidor, manda sobre o que
// ficou guardado no aparelho; e cada pendencia leva a tela que a resolve.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), push: jest.fn() } }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));
let mockEquipe: unknown[] | null;
jest.mock("@hooks/useQueuePolling", () => ({
  useProfessionalsWithQueueQuery: () => ({ data: mockEquipe ? { professionals: mockEquipe } : undefined }),
}));

const get = api.get as jest.Mock;
const inicial = useEstablishmentStore.getState();
const COMPLETA = {
  id: "e1",
  name: "Barbearia Um",
  service_type: "BARBERSHOP",
  phone: "11999990000",
  instagram: "barbearia.um",
  opening_time: "09:00:00",
  closing_time: "18:00:00",
  address: { neighborhood: "Centro" },
};
let detalhe: () => Promise<unknown>;
let semana: () => Promise<unknown>;

const abrir = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => useOwnerCompletion(), { wrapper }).result;
};
const pendentes = (r: ReturnType<typeof abrir>) =>
  [...r.current.completion.basic.items, ...r.current.completion.profile.items]
    .filter((i) => !i.done)
    .map((i) => i.key);
const semRota = () => Promise.reject({ response: { status: 404 } });

beforeEach(() => {
  jest.clearAllMocks();
  mockEquipe = [{ id: "p1" }];
  detalhe = async () => ({ data: COMPLETA });
  semana = semRota;
  get.mockImplementation((url: string) => (url.endsWith("/hours") ? semana() : detalhe()));
  useEstablishmentStore.setState({ establishment: { id: "e1", name: "Barbearia Um" } as never });
});

afterAll(() => useEstablishmentStore.setState(inicial, true));

describe("useOwnerCompletion", () => {
  it("o guardado está incompleto e o servidor tem tudo: nada fica pendente", async () => {
    const r = abrir();
    expect(pendentes(r)).toContain("address");
    await waitFor(() => expect(pendentes(r)).toEqual([]));
    expect(r.current.detail?.name).toBe("Barbearia Um");
    expect(r.current.professionalsCount).toBe(1);
  });

  it("o guardado está completo e o servidor não tem o telefone: o telefone fica pendente", async () => {
    useEstablishmentStore.setState({ establishment: COMPLETA as never });
    detalhe = async () => ({ data: { ...COMPLETA, phone: null } });
    const r = abrir();
    expect(pendentes(r)).toEqual([]);
    await waitFor(() => expect(pendentes(r)).toEqual(["phone"]));
  });

  it("o detalhe não carrega: vale o guardado", async () => {
    useEstablishmentStore.setState({ establishment: COMPLETA as never });
    detalhe = () => Promise.reject(new Error("sem rede"));
    const r = abrir();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(r.current.detail).toBeNull();
    expect(pendentes(r)).toEqual([]);
  });

  it("a semana manda no horário: definida, a loja fechada hoje não vira pendência", async () => {
    detalhe = async () => ({ data: { ...COMPLETA, opening_time: null, closing_time: null } });
    semana = async () => ({ data: { configured: true, weekly: [], exceptions: [], upcoming: [] } });
    const r = abrir();
    await waitFor(() => expect(pendentes(r)).toEqual([]));
  });

  it("a semana não foi definida: o horário fica pendente, mesmo com o horário antigo", async () => {
    semana = async () => ({ data: { configured: false, weekly: [], exceptions: [], upcoming: [] } });
    const r = abrir();
    await waitFor(() => expect(pendentes(r)).toEqual(["hours"]));
  });

  it("cada pendência leva à tela que a resolve", () => {
    useEstablishmentStore.setState({ establishment: { id: "e1" } as never });
    mockEquipe = [];
    const r = abrir();
    expect(Object.fromEntries(pendentes(r).map((k) => [k, r.current.routeFor(k)]))).toEqual({
      name: "/(owner)/establishment-registration",
      serviceType: "/(owner)/establishment-registration",
      address: "/(owner)/onboarding/address",
      hours: "/(owner)/establishment-hours",
      professionalWithService: "/(owner)/add-professional?establishmentId=e1",
      phone: "/(owner)/establishment-registration",
      instagram: "/(owner)/establishment-registration",
    });
    expect(r.current.routeFor("outra")).toBeUndefined();
  });

  it("a equipe ainda não lida não vira zero", () => {
    mockEquipe = null;
    expect(abrir().current.professionalsCount).toBeNull();
    mockEquipe = [];
    expect(abrir().current.professionalsCount).toBe(0);
  });

  it("sem loja, nada é buscado", () => {
    useEstablishmentStore.setState({ establishment: null });
    abrir();
    expect(get).not.toHaveBeenCalled();
  });
});
