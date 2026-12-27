import { act } from "@testing-library/react-native";

import RootIndex from "../../app/index";
import { ambienteDaApiConfere } from "@lib/ambienteDaApi";
import { waitForBackend } from "@lib/readiness";
import { useApresentacaoStore } from "@store/apresentacao.store";
import { useAuthStore } from "@store/auth.store";
import { useCortinaStore } from "@store/cortina.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): a porta do app. Espera o servidor e o login guardado, e so entao escolhe a
// tela. O desenho da abertura esta em ServerWarmup.test.tsx.
type PropsDaAbertura = { failed?: boolean; onRetry?: () => void; pronto?: boolean; onSaiu?: () => void };
let mockAbertura: PropsDaAbertura;
jest.mock("@components/ServerWarmup", () => ({
  ServerWarmup: (props: PropsDaAbertura) => {
    mockAbertura = props;
    return null;
  },
}));
jest.mock("@lib/readiness", () => ({ waitForBackend: jest.fn() }));
jest.mock("@lib/ambienteDaApi", () => ({ ambienteDaApiConfere: jest.fn() }));

const servidor = waitForBackend as jest.Mock;
const ambiente = ambienteDaApiConfere as jest.Mock;
const cobrir = jest.fn();
const lerLogin = jest.fn();
const iniciais = [useAuthStore.getState(), useApresentacaoStore.getState(), useCortinaStore.getState()] as const;

const abrir = async () => {
  renderWithProvider(<RootIndex />);
  await act(async () => undefined);
};
const estado = () => (mockAbertura.failed ? "falhou" : mockAbertura.pronto ? "pronto" : "esperando");

beforeEach(() => {
  jest.resetAllMocks();
  servidor.mockResolvedValue(true);
  ambiente.mockResolvedValue(true);
  useAuthStore.setState({ isLoading: false, isAuthenticated: false, user: null, loadStoredTokens: lerLogin });
  useApresentacaoStore.setState({ vista: true, restaurar: jest.fn(async () => undefined) } as never);
  useCortinaStore.setState({ cobrir });
});
afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useApresentacaoStore.setState(iniciais[1], true);
  useCortinaStore.setState(iniciais[2], true);
});

it("o servidor ainda não respondeu: espera, sem liberar login nem cadastro", async () => {
  servidor.mockReturnValue(new Promise(() => undefined));
  await abrir();
  expect(estado()).toBe("esperando");
  expect(cobrir).not.toHaveBeenCalled();
});

it("servidor pronto, mas o login guardado ainda não foi lido: continua esperando", async () => {
  useAuthStore.setState({ isLoading: true });
  await abrir();
  expect(lerLogin).toHaveBeenCalledTimes(1);
  expect(estado()).toBe("esperando");
  await act(async () => useAuthStore.setState({ isLoading: false }));
  expect(estado()).toBe("pronto");
});

it("o servidor não respondeu a tempo: oferece tentar de novo, e a nova tentativa abre", async () => {
  servidor.mockResolvedValueOnce(false);
  await abrir();
  expect(estado()).toBe("falhou");
  expect(ambiente).not.toHaveBeenCalled();
  await act(async () => mockAbertura.onRetry?.());
  expect(estado()).toBe("pronto");
});

it("a API é de outro ambiente: não segue (DEC-184)", async () => {
  ambiente.mockResolvedValue(false);
  await abrir();
  expect(estado()).toBe("falhou");
});

it.each([
  ["profissional", ["PROFESSIONAL"], true, "/(professional)/queue"],
  ["dono que também atende", ["OWNER", "PROFESSIONAL"], true, "/(professional)/queue"],
  ["só dono", ["OWNER"], true, "/(owner)/dashboard"],
  ["conta sem papel de parceiro", ["CLIENT"], true, "/(auth)"],
  ["sem login, já viu a apresentação", null, true, "/(auth)"],
  ["primeira vez no app", null, false, "/(auth)/apresentacao"],
])("%s: abre na tela certa", async (_quem, papeis, vista, rota) => {
  useAuthStore.setState({ isAuthenticated: !!papeis, user: papeis ? ({ roles: papeis } as never) : null });
  useApresentacaoStore.setState({ vista });
  await abrir();
  act(() => mockAbertura.onSaiu?.());
  expect(cobrir).toHaveBeenCalledWith({ rota });
});
