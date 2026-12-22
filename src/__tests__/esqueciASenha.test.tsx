import { Alert } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import ForgotPasswordScreen from "../../app/(auth)/forgot-password";
import { avisar, confirmar } from "@lib/confirmar";

// casos-de-teste-por-recurso (PAR-19, DEC-446): Entrada → Esqueci minha senha.
// O Maestro 09 so chega ao campo do codigo (o codigo vai por e-mail); o resto fica aqui.
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));
jest.mock("@lib/confirmar", () => ({
  avisar: jest.fn(async () => undefined),
  confirmar: jest.fn(async () => false),
}));
const mockForgot = jest.fn();
const mockReset = jest.fn();
jest.mock("@store/auth.store", () => ({
  useAuthStore: (sel: (s: unknown) => unknown) =>
    sel({ forgotPassword: mockForgot, resetPassword: mockReset }),
}));

const metricas = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function abrir() {
  return render(
    <SafeAreaProvider initialMetrics={metricas}>
      <ForgotPasswordScreen />
    </SafeAreaProvider>
  );
}

function erroDaApi(status: number, code?: string, headers: Record<string, string> = {}) {
  return Object.assign(new Error("api"), { response: { status, data: { code }, headers } });
}

async function irParaOCodigo() {
  mockForgot.mockResolvedValueOnce(undefined);
  abrir();
  fireEvent.changeText(screen.getByTestId("forgot-email"), " prof@teste.com ");
  fireEvent.press(screen.getByText("Enviar código"));
  await waitFor(() => expect(screen.getByTestId("forgot-code")).toBeTruthy());
}

let alerta: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alerta.mockRestore());

describe("Esqueci minha senha — passo 1, o e-mail", () => {
  it("e-mail invalido nao chama o servidor", () => {
    abrir();
    fireEvent.changeText(screen.getByTestId("forgot-email"), "sem-arroba");
    fireEvent.press(screen.getByText("Enviar código"));
    expect(mockForgot).not.toHaveBeenCalled();
  });

  it("envia o codigo para o e-mail sem espacos e passa ao passo do codigo", async () => {
    await irParaOCodigo();
    expect(mockForgot).toHaveBeenCalledWith("prof@teste.com");
    expect(alerta).toHaveBeenCalledWith("Código enviado", expect.stringContaining("prof@teste.com"));
  });

  it("e-mail sem conta oferece criar conta e leva ao cadastro", async () => {
    mockForgot.mockRejectedValueOnce(erroDaApi(404, "EMAIL_NOT_FOUND"));
    (confirmar as jest.Mock).mockResolvedValueOnce(true);
    abrir();
    fireEvent.changeText(screen.getByTestId("forgot-email"), "nova@teste.com");
    fireEvent.press(screen.getByText("Enviar código"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(auth)"));
    expect(confirmar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Não há conta com este e-mail" }));
  });

  it("e-mail sem conta e Corrigir e-mail: fica na tela", async () => {
    mockForgot.mockRejectedValueOnce(erroDaApi(404, "EMAIL_NOT_FOUND"));
    abrir();
    fireEvent.changeText(screen.getByTestId("forgot-email"), "nova@teste.com");
    fireEvent.press(screen.getByText("Enviar código"));
    await waitFor(() => expect(confirmar).toHaveBeenCalled());
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("forgot-code")).toBeNull();
  });

  it("passou do limite (429): pede para esperar", async () => {
    mockForgot.mockRejectedValueOnce(erroDaApi(429, undefined, { "retry-after": "60" }));
    abrir();
    fireEvent.changeText(screen.getByTestId("forgot-email"), "prof@teste.com");
    fireEvent.press(screen.getByText("Enviar código"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Espere um pouco", expect.any(String)));
  });

  it("outro erro: mensagem de erro e fica no e-mail", async () => {
    mockForgot.mockRejectedValueOnce(erroDaApi(500));
    abrir();
    fireEvent.changeText(screen.getByTestId("forgot-email"), "prof@teste.com");
    fireEvent.press(screen.getByText("Enviar código"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", expect.any(String)));
    expect(screen.queryByTestId("forgot-code")).toBeNull();
  });
});

describe("Esqueci minha senha — passo 2, o codigo e a senha nova", () => {
  it("codigo incompleto ou senhas diferentes nao chamam o servidor", async () => {
    await irParaOCodigo();
    fireEvent.changeText(screen.getByTestId("forgot-code"), "123");
    fireEvent.changeText(screen.getByTestId("forgot-password"), "Senha@123");
    fireEvent.changeText(screen.getByTestId("forgot-confirm"), "Senha@123");
    fireEvent.press(screen.getByText("Redefinir senha"));

    fireEvent.changeText(screen.getByTestId("forgot-code"), "123456");
    fireEvent.changeText(screen.getByTestId("forgot-confirm"), "Outra@123");
    fireEvent.press(screen.getByText("Redefinir senha"));
    expect(mockReset).not.toHaveBeenCalled();
  });

  it("tudo certo: troca a senha, avisa e leva ao login", async () => {
    await irParaOCodigo();
    mockReset.mockResolvedValueOnce(undefined);
    fireEvent.changeText(screen.getByTestId("forgot-code"), "123456");
    fireEvent.changeText(screen.getByTestId("forgot-password"), "Senha@123");
    fireEvent.changeText(screen.getByTestId("forgot-confirm"), "Senha@123");
    fireEvent.press(screen.getByText("Redefinir senha"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)/login"));
    expect(mockReset).toHaveBeenCalledWith("prof@teste.com", "123456", "Senha@123");
    expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Senha alterada" }));
  });

  it("codigo errado ou vencido: mensagem de erro e fica no formulario", async () => {
    await irParaOCodigo();
    mockReset.mockRejectedValueOnce(erroDaApi(400, "RESET_CODE_INVALID"));
    fireEvent.changeText(screen.getByTestId("forgot-code"), "654321");
    fireEvent.changeText(screen.getByTestId("forgot-password"), "Senha@123");
    fireEvent.changeText(screen.getByTestId("forgot-confirm"), "Senha@123");
    fireEvent.press(screen.getByText("Redefinir senha"));
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", expect.any(String)));
    expect(router.replace).not.toHaveBeenCalled();
  });
});
