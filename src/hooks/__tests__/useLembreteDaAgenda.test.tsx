import { renderHook, waitFor } from "@testing-library/react-native";
import { confirmar, escolherOpcao } from "@lib/confirmar";
import { useLembreteDaAgenda } from "../useLembreteDaAgenda";

jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), escolherOpcao: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const conf = confirmar as jest.Mock;
const esc = escolherOpcao as jest.Mock;
const base = { pendentesEmBreve: 0, semanaQueVem: false, inicioDaSemana: null, escondido: false };

function rodar(lembrete: any, primeira = true, ativo = true) {
  const deps = {
    primeira: jest.fn(async () => primeira),
    buscar: jest.fn(async () => lembrete),
    esconder: jest.fn(async () => {}),
    ir: jest.fn(),
  };
  renderHook(() => useLembreteDaAgenda(ativo, deps));
  return deps;
}

beforeEach(() => jest.clearAllMocks());

describe("useLembreteDaAgenda", () => {
  it("inativo ou nao e a primeira abertura: nada", async () => {
    const a = rodar(base, true, false);
    expect(a.primeira).not.toHaveBeenCalled();
    const b = rodar({ ...base, pendentesEmBreve: 1 }, false);
    await waitFor(() => expect(b.primeira).toHaveBeenCalled());
    expect(b.buscar).not.toHaveBeenCalled();
  });
  it("sem aviso: nao abre modal", async () => {
    const d = rodar(base);
    await waitFor(() => expect(d.buscar).toHaveBeenCalled());
    expect(conf).not.toHaveBeenCalled();
    expect(esc).not.toHaveBeenCalled();
  });
  it("pendentes: Ver leva as solicitacoes; Depois fica", async () => {
    conf.mockResolvedValueOnce(true);
    const d = rodar({ ...base, pendentesEmBreve: 2 });
    await waitFor(() => expect(d.ir).toHaveBeenCalledWith("/(professional)/cut-requests"));
    conf.mockResolvedValueOnce(false);
    const e = rodar({ ...base, pendentesEmBreve: 2 });
    await waitFor(() => expect(conf).toHaveBeenCalledTimes(2));
    expect(e.ir).not.toHaveBeenCalled();
  });
  it("semana: Liberar agenda leva a agenda; Nao ver mais esconde", async () => {
    esc.mockResolvedValueOnce("liberar");
    const d = rodar({ ...base, semanaQueVem: true });
    await waitFor(() => expect(d.ir).toHaveBeenCalledWith("/(professional)/agenda"));
    esc.mockResolvedValueOnce("esconder");
    const e = rodar({ ...base, semanaQueVem: true });
    await waitFor(() => expect(e.esconder).toHaveBeenCalledWith(true));
    expect(e.ir).not.toHaveBeenCalled();
  });
});
