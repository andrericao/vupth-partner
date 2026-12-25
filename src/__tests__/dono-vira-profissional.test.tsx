import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import AddProfessionalScreen from "../../app/(owner)/(tabs)/add-professional";
import { api } from "@lib/api";
import { avisar, confirmar } from "@lib/confirmar";
import { useAuthStore } from "@store/auth.store";
import { useEstablishmentStore } from "@store/establishment.store";
import { useProfessionalStore } from "@store/professional.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// faltas-de-teste-da-varredura (DEC-481): o dono cria o proprio perfil profissional. Quando ele ja
// tem um (409), ha tres caminhos: ja nesta loja, em outra, ou sem loja.
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({ establishmentId: "e1" }),
}));
jest.mock("expo-secure-store", () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@hooks/useSolicitacoesDeVinculo", () => ({ useSolicitacoesDeVinculo: () => 0 }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn(), confirmarComSaibaMais: jest.fn() }));
jest.mock("@lib/api", () => ({ api: { get: jest.fn() }, getApiErrorMessage: (_e: unknown, m: string) => m, aoContaDesativada: jest.fn() }));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const get = api.get as jest.Mock;
const perguntar = confirmar as jest.Mock;
const criar = jest.fn();
const prof = { setProfessional: jest.fn(), switchEstablishment: jest.fn(), affiliate: jest.fn(), fetchMe: jest.fn() };
const renovarSessao = jest.fn();
const iniciais = [useAuthStore.getState(), useEstablishmentStore.getState(), useProfessionalStore.getState()] as const;
let alerta: jest.SpyInstance;

const criarPerfil = (nome = "Bia") => {
  renderWithProvider(<AddProfessionalScreen />);
  fireEvent.press(screen.getByTestId("path-me"));
  fireEvent.changeText(screen.getByPlaceholderText("Ex: João Silva"), nome);
  fireEvent.press(screen.getByText("Criar meu perfil profissional"));
};

beforeEach(() => {
  jest.resetAllMocks();
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useAuthStore.setState({ user: { roles: ["OWNER"] }, refreshToken: renovarSessao } as never);
  useEstablishmentStore.setState({ quickCreateProfessional: criar } as never);
  useProfessionalStore.setState(prof as never);
});

afterAll(() => {
  useAuthStore.setState(iniciais[0], true);
  useEstablishmentStore.setState(iniciais[1], true);
  useProfessionalStore.setState(iniciais[2], true);
});

describe("O dono vira profissional", () => {
  it("sem nome não vai ao servidor", () => {
    criarPerfil("  ");
    expect(screen.getByText("Nome obrigatório")).toBeTruthy();
    expect(criar).not.toHaveBeenCalled();
  });

  it("criado: renova a sessão e leva a cadastrar os serviços", async () => {
    criar.mockResolvedValue({ id: "p1", name: "Bia" });
    perguntar.mockResolvedValue(true);
    criarPerfil(" Bia ");
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(professional)/my-services?from=settings"));
    expect(criar).toHaveBeenCalledWith("Bia", "e1", "BARBER");
    expect(renovarSessao).toHaveBeenCalledTimes(1);
  });

  describe("já tem perfil (409)", () => {
    beforeEach(() => criar.mockRejectedValue({ response: { status: 409, data: { code: "USER_ALREADY_PROFESSIONAL" } } }));

    it("já nesta loja: só atualiza o aparelho, sem vincular de novo", async () => {
      get.mockResolvedValue({ data: { id: "p1", establishment_id: "e1" } });
      criarPerfil();
      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(prof.setProfessional).toHaveBeenCalledWith({ id: "p1", establishment_id: "e1" });
      expect(prof.switchEstablishment).not.toHaveBeenCalled();
      expect(prof.affiliate).not.toHaveBeenCalled();
      expect(avisar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Tudo certo" }));
    });

    it("em outra loja: troca para esta", async () => {
      get.mockResolvedValue({ data: { id: "p1", establishment_id: "e2" } });
      criarPerfil();
      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(prof.switchEstablishment).toHaveBeenCalledWith("e1");
      expect(prof.affiliate).not.toHaveBeenCalled();
      expect(prof.fetchMe).toHaveBeenCalledTimes(1);
    });

    it("sem loja: vincula a esta", async () => {
      get.mockResolvedValue({ data: { id: "p1", establishment_id: null } });
      criarPerfil();
      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(prof.affiliate).toHaveBeenCalledWith("e1");
      expect(prof.switchEstablishment).not.toHaveBeenCalled();
      expect(prof.fetchMe).toHaveBeenCalledTimes(1);
    });

    it("o vínculo que falha avisa e continua na tela", async () => {
      get.mockResolvedValue({ data: { id: "p1", establishment_id: null } });
      prof.affiliate.mockRejectedValue(new Error("500"));
      criarPerfil();
      await waitFor(() =>
        expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível verificar o perfil profissional.")
      );
      expect(router.back).not.toHaveBeenCalled();
      expect(avisar).not.toHaveBeenCalled();
    });
  });

  it("outro erro do servidor avisa, sem mexer no vínculo", async () => {
    criar.mockRejectedValue({ response: { status: 500 } });
    criarPerfil();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", "Não foi possível criar o profissional."));
    expect(get).not.toHaveBeenCalled();
  });
});
