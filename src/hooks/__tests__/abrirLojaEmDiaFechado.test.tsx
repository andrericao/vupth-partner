import { Alert } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { router } from "expo-router";
import { antesDeTrabalhar } from "@lib/abrirHoje";
import { confirmar } from "@lib/confirmar";
import { useDiaFechado } from "@hooks/useDiaFechado";
import { useLiberarAgenda } from "@hooks/useLiberarAgenda";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@lib/abrirHoje", () => ({ antesDeTrabalhar: jest.fn() }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn() }));

const eu = (extra: object) =>
  useProfessionalStore.setState({ professional: { id: "p1", work_status: "OFF", ...extra } as any });

beforeEach(() => jest.clearAllMocks());

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("useDiaFechado", () => {
  it.each([
    ["seguir", true, 0],
    ["abrir", false, 1],
    ["parar", false, 0],
  ] as const)("%s", async (passo, segue, navegacoes) => {
    eu({ operation_mode: "AGENDA_ONLY" });
    (antesDeTrabalhar as jest.Mock).mockResolvedValue(passo);
    const { result } = renderHook(() => useDiaFechado("queue-options"));
    expect(await result.current()).toBe(segue);
    expect(antesDeTrabalhar).toHaveBeenCalledWith("indisponivel", "AGENDA_ONLY");
    expect(router.push).toHaveBeenCalledTimes(navegacoes);
    if (navegacoes) expect(router.push).toHaveBeenCalledWith("/(professional)/horario-de-hoje?from=queue-options");
  });
});

describe("useLiberarAgenda", () => {
  it("com fila, ou sem o campo do Backend, não existe", () => {
    eu({ operation_mode: "QUEUE", accepting_appointments: true });
    expect(renderHook(() => useLiberarAgenda()).result.current).toBeNull();
    eu({ operation_mode: "AGENDA_ONLY", accepting_appointments: null });
    expect(renderHook(() => useLiberarAgenda()).result.current).toBeNull();
  });

  it("fechar confirma; liberar é direto; erro avisa", async () => {
    const mudar = jest.fn().mockResolvedValue(undefined);
    useProfessionalStore.setState({ setAcceptingAppointments: mudar });
    eu({ operation_mode: "AGENDA_ONLY", accepting_appointments: true });
    const { result } = renderHook(() => useLiberarAgenda());
    (confirmar as jest.Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await act(async () => result.current?.alternar());
    expect(mudar).not.toHaveBeenCalled();
    await act(async () => result.current?.alternar());
    expect(mudar).toHaveBeenCalledWith(false);

    act(() => eu({ operation_mode: "AGENDA_ONLY", accepting_appointments: false }));
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mudar.mockRejectedValueOnce(new Error("x"));
    await act(async () => result.current?.alternar());
    expect(confirmar).toHaveBeenCalledTimes(2);
    expect(mudar).toHaveBeenLastCalledWith(true);
    expect(alerta).toHaveBeenCalledWith("Erro", expect.any(String));
  });
});
