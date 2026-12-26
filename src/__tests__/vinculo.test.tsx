import { Alert, Text } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import SettingsVinculoScreen from "../../app/(professional)/settings-vinculo";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { useProfessionalStore } from "@store/professional.store";
import { confirmar } from "@lib/confirmar";
import { aceitarPosse, listarConvitesDePosse, recusarPosse } from "@lib/posseDaLoja";

// faltas-de-teste-da-varredura (22 de 24): a tela Vinculo do profissional.
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn() }));
jest.mock("@lib/api", () => ({
  api: { get: jest.fn() },
  aoContaDesativada: jest.fn(),
  getApiErrorMessage: (e: any, padrao: string) => e?.response?.data?.message ?? padrao,
}));
jest.mock("@lib/posseDaLoja", () => ({
  aceitarPosse: jest.fn(),
  recusarPosse: jest.fn(),
  listarConvitesDePosse: jest.fn(),
  mensagemDaPosse: () => "Convite cancelado.",
}));
const mockRN = { Text };
jest.mock("@components/ScreenHeader", () => ({
  ScreenHeader: ({ title }: { title: string }) => {
    const T = mockRN.Text;
    return <T>{title}</T>;
  },
}));

const CONVITE = { id: "a1", status: "PENDING", type: "INVITATION", establishmentName: "Barbearia do Zé" };
const POSSE = { id: "p1", status: "PENDING", establishment_name: "Salão Azul", from_owner_name: "Lia" };
const NA_LOJA = { id: "u1", establishment_id: "l1", establishment_name: "Barbearia do Zé" };
const SEM_LOJA = { id: "u1", establishment_id: null, establishment_name: null };

const fetchMyAffiliations = jest.fn();
const acceptAffiliation = jest.fn();
const rejectAffiliation = jest.fn();
const leaveEstablishment = jest.fn();
const fetchMe = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  fetchMyAffiliations.mockReset().mockResolvedValue([]);
  acceptAffiliation.mockReset().mockResolvedValue(undefined);
  rejectAffiliation.mockReset().mockResolvedValue(undefined);
  leaveEstablishment.mockReset().mockResolvedValue(undefined);
  fetchMe.mockReset().mockResolvedValue(undefined);
  (listarConvitesDePosse as jest.Mock).mockReset().mockResolvedValue([]);
  (aceitarPosse as jest.Mock).mockReset().mockResolvedValue(undefined);
  (recusarPosse as jest.Mock).mockReset().mockResolvedValue(undefined);
  (confirmar as jest.Mock).mockReset().mockResolvedValue(true);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

async function abrir(professional: any = SEM_LOJA) {
  useProfessionalStore.setState({
    professional, fetchMyAffiliations, acceptAffiliation, rejectAffiliation, leaveEstablishment, fetchMe,
  } as any);
  renderWithProvider(<SettingsVinculoScreen />);
  await waitFor(() => expect(listarConvitesDePosse).toHaveBeenCalled());
}

describe("Vínculo · a loja", () => {
  it("sem o perfil ainda, nao diz que nao ha vinculo", async () => {
    await abrir(null);
    expect(screen.getByTestId("vinculo-carregando")).toBeTruthy();
    expect(screen.queryByText("Não vinculado")).toBeNull();
  });

  it("sem loja: leva a busca", async () => {
    await abrir();
    expect(screen.getByText("Não vinculado")).toBeTruthy();
    fireEvent.press(screen.getByText("Buscar estabelecimento"));
    expect(router.push).toHaveBeenCalledWith("/(professional)/find-establishment");
  });

  it("sair da loja: so depois de confirmar", async () => {
    (confirmar as jest.Mock).mockResolvedValueOnce(false);
    await abrir(NA_LOJA);
    fireEvent.press(screen.getByText("Sair da loja"));
    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1));
    expect(leaveEstablishment).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Sair da loja"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Desafiliado", expect.any(String)));
    expect(leaveEstablishment).toHaveBeenCalledTimes(1);
  });

  it("o servidor recusa a saida: mostra o motivo dele", async () => {
    leaveEstablishment.mockRejectedValue({ response: { data: { message: "Finalize o atendimento antes de sair." } } });
    await abrir(NA_LOJA);
    fireEvent.press(screen.getByText("Sair da loja"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Finalize o atendimento antes de sair."));
  });
});

describe("Vínculo · convites", () => {
  it("mostra so o convite pendente que veio da loja; aceitar o tira da lista", async () => {
    fetchMyAffiliations.mockResolvedValue([
      CONVITE,
      { ...CONVITE, id: "a2", type: "REQUEST", establishmentName: "Pedido meu" },
      { ...CONVITE, id: "a3", status: "REJECTED", establishmentName: "Recusado" },
    ]);
    await abrir();
    expect(await screen.findByText("Barbearia do Zé")).toBeTruthy();
    expect(screen.queryByText("Pedido meu")).toBeNull();
    expect(screen.queryByText("Recusado")).toBeNull();

    fireEvent.press(screen.getByText("Aceitar"));
    await waitFor(() => expect(acceptAffiliation).toHaveBeenCalledWith("a1"));
    await waitFor(() => expect(screen.queryByText("Convites de vinculação")).toBeNull());
  });

  it("recusar: confirma e tira da lista", async () => {
    fetchMyAffiliations.mockResolvedValue([CONVITE]);
    await abrir();
    fireEvent.press(await screen.findByText("Recusar"));
    await waitFor(() => expect(rejectAffiliation).toHaveBeenCalledWith("a1"));
    await waitFor(() => expect(screen.queryByText("Convites de vinculação")).toBeNull());
  });

  it("convite que a loja cancelou: diz o erro, le de novo e ele sai", async () => {
    fetchMyAffiliations.mockResolvedValueOnce([CONVITE]);
    acceptAffiliation.mockRejectedValue(new Error("409"));
    await abrir();
    fireEvent.press(await screen.findByText("Aceitar"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Não foi possível aceitar o convite."));
    await waitFor(() => expect(screen.queryByText("Convites de vinculação")).toBeNull());
  });

  it("sem conseguir ler, diz; Tentar de novo le outra vez", async () => {
    fetchMyAffiliations.mockRejectedValueOnce(new Error("sem rede"));
    await abrir();
    expect(await screen.findByText("Não foi possível carregar os seus convites.")).toBeTruthy();

    fetchMyAffiliations.mockResolvedValue([CONVITE]);
    fireEvent.press(screen.getByText("Tentar de novo"));
    expect(await screen.findByText("Barbearia do Zé")).toBeTruthy();
    expect(screen.queryByTestId("convites-nao-carregaram")).toBeNull();
  });

  it("so os convites de posse falharam: tambem diz", async () => {
    (listarConvitesDePosse as jest.Mock).mockRejectedValue(new Error("sem rede"));
    await abrir();
    expect(await screen.findByTestId("convites-nao-carregaram")).toBeTruthy();
  });
});

describe("Vínculo · posse da loja", () => {
  it("aceitar: le o perfil de novo e avisa", async () => {
    (listarConvitesDePosse as jest.Mock).mockResolvedValue([POSSE]);
    await abrir();
    fireEvent.press(await screen.findByText("Aceitar"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Posse aceita", expect.any(String)));
    expect(aceitarPosse).toHaveBeenCalledWith("p1");
    expect(fetchMe).toHaveBeenCalled();
    expect(screen.queryByTestId("convites-de-posse")).toBeNull();
  });

  it("recusar: tira da lista, sem aviso", async () => {
    (listarConvitesDePosse as jest.Mock).mockResolvedValue([POSSE]);
    await abrir();
    fireEvent.press(await screen.findByText("Recusar"));
    await waitFor(() => expect(recusarPosse).toHaveBeenCalledWith("p1"));
    await waitFor(() => expect(screen.queryByTestId("convites-de-posse")).toBeNull());
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it("pedido que o dono cancelou: diz o motivo e ele sai", async () => {
    (listarConvitesDePosse as jest.Mock).mockResolvedValueOnce([POSSE]);
    (aceitarPosse as jest.Mock).mockRejectedValue(new Error("404"));
    await abrir();
    fireEvent.press(await screen.findByText("Aceitar"));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith("Erro", "Convite cancelado."));
    await waitFor(() => expect(screen.queryByTestId("convites-de-posse")).toBeNull());
  });
});
