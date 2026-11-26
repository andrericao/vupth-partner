import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import ApresentacaoDoParceiro from "../../app/(auth)/apresentacao";
import { getEntryRoute } from "@lib/routing";
import { PASSOS_DA_APRESENTACAO } from "@lib/apresentacaoDoParceiro";

// A apresentacao de primeira abertura do parceiro: tres passos antes da escolha
// de papel. O que sustenta a tela (um assunto por passo, progresso, "Pular" a
// vista, saida pro app sem pedir conta) so vale se continuar verdadeiro depois
// do proximo refactor.

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock("@components/CommitDoCodigo", () => ({ CommitDoCodigo: () => null }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}));
// O escuro so vale com a liberacao aberta.
jest.mock("@theme/liberacao", () => ({ ESCURO_LIBERADO: true }));

const metricas = (bottom: number) => ({
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom },
});

function abrir(bottom = 34) {
  return render(
    <SafeAreaProvider initialMetrics={metricas(bottom)}>
      <ApresentacaoDoParceiro />
    </SafeAreaProvider>
  );
}

async function avancar() {
  await act(async () => {
    fireEvent.press(screen.getByTestId("apresentacao-cta"));
  });
}

describe("apresentação do parceiro", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("abre no primeiro passo, com título, frase e o botão de seguir", () => {
    abrir();
    expect(screen.getByTestId("apresentacao-titulo")).toHaveTextContent("Tudo num lugar");
    expect(screen.getByTestId("apresentacao-frase")).toHaveTextContent(
      PASSOS_DA_APRESENTACAO[0].frase
    );
    expect(within(screen.getByTestId("apresentacao-cta")).getByText("Continuar")).toBeTruthy();
    expect(screen.getByText("Pular")).toBeTruthy();
  });

  it("o progresso anda de 1 a 3 e o último passo não tem 'Pular'", async () => {
    abrir();
    expect(screen.getByTestId("apresentacao-progresso").props.accessibilityValue).toEqual({
      min: 1,
      max: 3,
      now: 1,
    });

    await avancar();
    expect(screen.getByTestId("apresentacao-titulo")).toHaveTextContent("Sua fila, sua ordem");
    expect(screen.getByTestId("apresentacao-progresso").props.accessibilityValue).toEqual({
      min: 1,
      max: 3,
      now: 2,
    });

    await avancar();
    expect(screen.getByTestId("apresentacao-titulo")).toHaveTextContent("O cliente chega na hora");
    expect(screen.getByTestId("apresentacao-progresso").props.accessibilityValue).toEqual({
      min: 1,
      max: 3,
      now: 3,
    });
    // No último passo o próprio botão sai: "Pular" seria um segundo caminho
    // pro mesmo lugar, na hora da decisão.
    expect(screen.queryByText("Pular")).toBeNull();
  });

  it("cada passo mostra a vinheta dele — o produto desenhado, não descrito", async () => {
    abrir();
    expect(screen.getByTestId("vinheta-tudo")).toBeTruthy();
    await avancar();
    expect(screen.getByTestId("vinheta-fila")).toBeTruthy();
    expect(screen.queryByTestId("vinheta-tudo")).toBeNull();
    await avancar();
    expect(screen.getByTestId("vinheta-hora")).toBeTruthy();
  });

  it("o último passo leva para a escolha de papel — sem pedir conta", async () => {
    abrir();
    await avancar();
    await avancar();
    expect(within(screen.getByTestId("apresentacao-cta")).getByText("Começar")).toBeTruthy();

    await avancar();
    expect(router.replace).toHaveBeenCalledWith("/(auth)");
  });

  it("'Pular' sai da apresentação em qualquer passo", async () => {
    abrir();
    await act(async () => {
      fireEvent.press(screen.getByTestId("apresentacao-pular"));
    });
    expect(router.replace).toHaveBeenCalledWith("/(auth)");
  });

  it("o rodapé fica fixo, fora da rolagem, com os termos e a versão", () => {
    abrir();
    const rolagem = screen.getByTestId("apresentacao-rolagem");
    expect(within(rolagem).queryByTestId("apresentacao-rodape")).toBeNull();
    expect(within(rolagem).queryByTestId("apresentacao-cta")).toBeNull();

    const rodape = within(screen.getByTestId("apresentacao-rodape"));
    expect(rodape.getByTestId("link-termos")).toBeTruthy();
    expect(rodape.getByTestId("link-privacidade")).toBeTruthy();
  });

  it("o progresso e a saída ficam fora da rolagem: a vista do tempo todo", () => {
    abrir();
    const rolagem = screen.getByTestId("apresentacao-rolagem");
    expect(within(rolagem).queryByTestId("apresentacao-progresso")).toBeNull();
    expect(within(rolagem).queryByTestId("apresentacao-pular")).toBeNull();
  });
});

describe("getEntryRoute — para onde a abertura leva", () => {
  it("quem já tem papel de parceiro vai direto pro app", () => {
    expect(
      getEntryRoute({ isAuthenticated: true, roles: ["OWNER"], apresentacaoVista: false })
    ).toBe("/(owner)/dashboard");
  });

  it("quem ainda não viu a apresentação vai pra ela, uma vez", () => {
    expect(
      getEntryRoute({ isAuthenticated: false, roles: [], apresentacaoVista: false })
    ).toBe("/(auth)/apresentacao");
  });

  it("quem já viu cai na escolha de papel", () => {
    expect(
      getEntryRoute({ isAuthenticated: false, roles: [], apresentacaoVista: true })
    ).toBe("/(auth)");
  });

  it("logado sem papel de parceiro também passa pela escolha (não volta pra apresentação)", () => {
    expect(
      getEntryRoute({ isAuthenticated: true, roles: [], apresentacaoVista: true })
    ).toBe("/(auth)");
  });
});
