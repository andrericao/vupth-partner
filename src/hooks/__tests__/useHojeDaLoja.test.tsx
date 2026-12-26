import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { useHojeDaLoja } from "../useHojeDaLoja";
import { datasDoPeriodo } from "@lib/saldo";
import { periodRange } from "@lib/time";
import { paramsDoHistorico } from "@lib/historicoDoPeriodo";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";

// fuso-da-loja (DEC-519, passo 3e): "Hoje" nos Relatorios e o dia da loja. O celular dos testes esta em Brasilia.
describe("useHojeDaLoja", () => {
  let client: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const fuso = (loja: string, time_zone?: string) => client.setQueryData(["professionals-with-queue", loja], { time_zone });

  beforeEach(() => {
    client = new QueryClient();
    useProfessionalStore.setState({ professional: { id: "p1", establishment_id: "manaus" } } as never);
    useEstablishmentStore.setState({ establishment: { id: "noronha" } } as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    client.clear();
    useProfessionalStore.setState({ professional: null } as never);
    useEstablishmentStore.setState({ establishment: null } as never);
  });
  const as = (iso: string) => jest.useFakeTimers({ now: new Date(iso) });

  it("00:30 em Brasilia: em Manaus ainda e ontem; cada perfil le a loja dele", () => {
    as("2026-12-24T03:30:00Z");
    fuso("manaus", "America/Manaus");
    fuso("noronha", "America/Noronha");
    const pro = renderHook(() => useHojeDaLoja("profissional"), { wrapper }).result.current();
    const dono = renderHook(() => useHojeDaLoja("dono"), { wrapper }).result.current();
    expect(periodRange("day", pro)).toEqual({ dateFrom: "2026-12-23", dateTo: "2026-12-23" });
    expect(datasDoPeriodo("7dias", pro)).toEqual({ dateFrom: "2026-12-17", dateTo: "2026-12-23" });
    expect(paramsDoHistorico("p1", "ALL", "day", pro)).toMatchObject({ dateFrom: "2026-12-23", dateTo: "2026-12-23" });
    expect(periodRange("day", dono).dateTo).toBe("2026-12-24");
  });

  it("23:30 em Brasilia: em Noronha ja e amanha", () => {
    as("2026-12-24T02:30:00Z");
    fuso("noronha", "America/Noronha");
    const dono = renderHook(() => useHojeDaLoja("dono"), { wrapper }).result.current();
    expect(periodRange("day", dono)).toEqual({ dateFrom: "2026-12-24", dateTo: "2026-12-24" });
  });

  it("sem a leitura ou sem o campo: Brasilia; o dia e lido na hora do pedido", () => {
    as("2026-12-24T02:30:00Z");
    const { result } = renderHook(() => useHojeDaLoja("profissional"), { wrapper });
    expect(periodRange("day", result.current()).dateTo).toBe("2026-12-23");
    fuso("manaus");
    expect(periodRange("day", result.current()).dateTo).toBe("2026-12-23");
    jest.setSystemTime(new Date("2026-12-24T03:00:00Z"));
    expect(periodRange("day", result.current()).dateTo).toBe("2026-12-24");
  });
});
