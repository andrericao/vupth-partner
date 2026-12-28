import { renderHook } from "@testing-library/react-native";
import { router } from "expo-router";
import { antesDeTrabalhar } from "@lib/abrirHoje";
import { useDiaFechado } from "@hooks/useDiaFechado";
import { useProfessionalStore } from "@store/professional.store";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@lib/abrirHoje", () => ({ antesDeTrabalhar: jest.fn() }));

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
