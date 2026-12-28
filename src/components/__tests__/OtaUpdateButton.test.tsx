import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Updates from "expo-updates";

import { OtaUpdateButton } from "../OtaUpdateButton";

// jest.mock e icado pelo babel: vale mesmo abaixo do import.

const mockAvisar = jest.fn();
jest.mock("@lib/confirmar", () => ({ avisar: (...a: unknown[]) => mockAvisar(...a) }));
let mockLigado = true;
jest.mock("expo-updates", () => ({
  get isEnabled() {
    return mockLigado;
  },
  runtimeVersion: "1.3.0",
  channel: "staging",
  updateId: "abcdef1234567890",
  createdAt: null,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

// O painel dos 7 toques e o mesmo gesto do client (Alexia 21/08) e, desde
// 16/09, o mesmo conteudo: tempo real + push.
describe("OtaUpdateButton", () => {
  it("mostra versao, canal e OTA numa linha so", () => {
    const { getByTestId } = render(<OtaUpdateButton />);
    expect(getByTestId("version-line")).toHaveTextContent("1.3.0 · staging · OTA abcdef12");
  });

  it("o painel so abre no 7o toque, com os DOIS cartoes", () => {
    const { getByTestId, queryByTestId } = render(<OtaUpdateButton />);
    for (let i = 0; i < 6; i++) fireEvent.press(getByTestId("version-line"));
    expect(queryByTestId("ws-diagnostics")).toBeNull();

    fireEvent.press(getByTestId("version-line"));
    expect(getByTestId("ws-diagnostics")).toBeTruthy();
    expect(getByTestId("push-diagnostics")).toBeTruthy();
  });
});

// recursos-sem-teste (DEC-592): o que o botao faz, e o que diz quando nao da.
describe("Verificar atualização", () => {
  const ver = Updates.checkForUpdateAsync as jest.Mock;
  const baixar = Updates.fetchUpdateAsync as jest.Mock;
  const reiniciar = Updates.reloadAsync as jest.Mock;
  let alerta: jest.SpyInstance;
  beforeEach(() => {
    for (const m of [ver, baixar, reiniciar, mockAvisar]) m.mockReset();
    mockLigado = true;
    alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  });
  afterEach(() => alerta.mockRestore());
  const tocar = () => {
    render(<OtaUpdateButton />);
    fireEvent.press(screen.getByTestId("check-update"));
  };

  it("com versão nova: baixa, avisa e só reinicia depois do OK", async () => {
    let ok: () => void = () => undefined;
    ver.mockResolvedValue({ isAvailable: true });
    mockAvisar.mockReturnValue(new Promise<void>((r) => (ok = r)));
    tocar();
    await waitFor(() =>
      expect(mockAvisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Atualização baixada" }))
    );
    expect(baixar).toHaveBeenCalledTimes(1);
    expect(reiniciar).not.toHaveBeenCalled();
    await act(async () => ok());
    await waitFor(() => expect(reiniciar).toHaveBeenCalledTimes(1));
    expect(alerta).not.toHaveBeenCalled();
  });

  it("sem versão nova: diz que está em dia e não baixa nada", async () => {
    ver.mockResolvedValue({ isAvailable: false });
    tocar();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Tudo certo", "Você já está na versão mais recente."));
    expect(baixar).not.toHaveBeenCalled();
    expect(await screen.findByText("Verificar atualização")).toBeTruthy();
  });

  it("sem internet: fala da internet, não de APK, e o botão volta", async () => {
    ver.mockRejectedValue(new Error("network"));
    tocar();
    await waitFor(() =>
      expect(alerta).toHaveBeenCalledWith("Não foi possível verificar", "Verifique sua internet e tente novamente.")
    );
    expect(await screen.findByText("Verificar atualização")).toBeTruthy();
  });

  it("no modo de desenvolvimento explica que não há atualização", async () => {
    mockLigado = false;
    ver.mockRejectedValue(new Error("dev"));
    tocar();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Sem atualização", expect.stringContaining("Expo Go")));
  });

  it("enquanto verifica, outro toque não verifica de novo", async () => {
    let fim: (r: object) => void = () => undefined;
    ver.mockReturnValue(new Promise((r) => (fim = r)));
    tocar();
    expect(screen.getByText("Verificando...")).toBeTruthy();
    fireEvent.press(screen.getByTestId("check-update"));
    expect(ver).toHaveBeenCalledTimes(1);
    await act(async () => fim({ isAvailable: false }));
    expect(screen.getByText("Verificar atualização")).toBeTruthy();
  });
});
