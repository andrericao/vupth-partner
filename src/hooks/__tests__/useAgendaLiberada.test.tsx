import type { ReactNode } from "react";
import { Alert } from "react-native";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAgendaLiberada } from "@hooks/useAgendaLiberada";
import { api } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { useProfessionalStore } from "@store/professional.store";

// toggle-agenda-do-dia (DEC-583), contrato do Backend de 26/12.
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), patch: jest.fn() },
  getApiErrorMessage: (_e: unknown, m: string) => m,
  aoContaDesativada: jest.fn(),
}));
jest.setTimeout(20000);

const rede = api as unknown as Record<"get" | "patch", jest.Mock>;
const ROTA = "/professional/me/hours/today";
const montar = (eu: object) => {
  useProfessionalStore.setState({ professional: { id: "p1", work_status: "WORKING", operation_mode: "AGENDA_ONLY", ...eu } as never });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return renderHook(() => useAgendaLiberada(), { wrapper }).result;
};

beforeEach(() => {
  jest.clearAllMocks();
  rede.get.mockResolvedValue({ data: { agenda_released: true } });
});

it("com fila, não existe; só agenda e Fora, nada a mostrar", async () => {
  expect(montar({ operation_mode: "QUEUE" }).current).toBeNull();
  expect(montar({ work_status: "OFF" }).current?.liberada).toBeNull();
  await act(async () => undefined);
  expect(rede.get).not.toHaveBeenCalled();
});

it("o servidor não respondeu: nada a mostrar", async () => {
  rede.get.mockRejectedValue(new Error("rede"));
  const hook = montar({});
  await waitFor(() => expect(rede.get).toHaveBeenCalledWith(ROTA));
  await act(async () => undefined);
  expect(hook.current?.liberada).toBeNull();
});

it("fechar confirma e vale só hoje; liberar é direto; recusado, avisa", async () => {
  const hook = montar({});
  await waitFor(() => expect(hook.current?.liberada).toBe(true));
  (confirmar as jest.Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await act(async () => hook.current?.alternar());
  expect(rede.patch).not.toHaveBeenCalled();

  rede.patch.mockResolvedValueOnce({ data: { agenda_released: false, agenda_closed_today: true } });
  await act(async () => hook.current?.alternar());
  expect(confirmar).toHaveBeenLastCalledWith(expect.objectContaining({ titulo: "Fechar agenda de hoje" }));
  expect(rede.patch).toHaveBeenLastCalledWith(ROTA, { agenda_released: false });
  await waitFor(() => expect(hook.current?.liberada).toBe(false));

  const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  rede.patch.mockRejectedValueOnce(new Error("500"));
  await act(async () => hook.current?.alternar());
  expect(confirmar).toHaveBeenCalledTimes(2);
  expect(rede.patch).toHaveBeenLastCalledWith(ROTA, { agenda_released: true });
  expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível atualizar a agenda.");
  expect(hook.current?.liberada).toBe(false);
  alerta.mockRestore();
});
