import { Alert } from "react-native";
import { configure, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import AddressScreen from "../../app/(owner)/onboarding/address";
import { lookupCep } from "@lib/cep";
import { avisar, confirmar } from "@lib/confirmar";
import { useEstablishmentStore } from "@store/establishment.store";
import { renderWithProvider } from "../test-utils/renderWithProvider";
import { sumiu } from "../test-utils/sumiu";

// faltas-de-teste-da-varredura (DEC-481): CEP que não existe, salvar sem ponto no mapa e editar.
jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), replace: jest.fn() } }));
jest.mock("@lib/confirmar", () => ({ confirmar: jest.fn(), avisar: jest.fn() }));
jest.mock("@lib/cep", () => ({ lookupCep: jest.fn() }));
jest.mock("@lib/localizacao", () => ({ pegarLocalizacao: jest.fn(), preencherVazios: jest.fn() }));
jest.mock("@lib/pontoPeloGps", () => ({ pontoJaMarcado: jest.fn(async () => true), marcarPonto: jest.fn() }));
jest.setTimeout(20000);
configure({ asyncUtilTimeout: 8000 });

const cep = lookupCep as jest.Mock;
const loja = { fetchEstablishmentById: jest.fn(), addAddress: jest.fn(), updateAddress: jest.fn() };
const salvo = {
  addressId: "a1",
  street: "Rua A",
  number: "10",
  neighborhood: "Centro",
  city: "São Paulo",
  state: "SP",
  zipCode: "01310100",
};
const inicial = useEstablishmentStore.getState();
let alerta: jest.SpyInstance;

const campo = (exemplo: string) => screen.getByPlaceholderText(exemplo);
const abrir = async (address: unknown) => {
  loja.fetchEstablishmentById.mockResolvedValue({ address });
  renderWithProvider(<AddressScreen />);
  if (address) await waitFor(() => expect(campo("Rua de exemplo").props.value).toBe("Rua A"));
  else await waitFor(() => expect(loja.fetchEstablishmentById).toHaveBeenCalled());
};
const preencher = () => {
  fireEvent.changeText(campo("Rua de exemplo"), "Rua B");
  fireEvent.changeText(campo("123"), "20");
  fireEvent.changeText(campo("Bairro"), "Sul");
  fireEvent.changeText(campo("Cidade"), "Campinas");
  fireEvent.changeText(campo("SP"), "SP");
};
const salvar = () => fireEvent.press(screen.getByText("Salvar endereço"));

beforeEach(() => {
  jest.clearAllMocks();
  Object.values(loja).forEach((f) => f.mockReset().mockResolvedValue({}));
  (confirmar as jest.Mock).mockResolvedValue(false);
  cep.mockReset().mockResolvedValue(null);
  alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  useEstablishmentStore.setState({ establishment: { id: "e1" }, ...loja } as never);
});

afterAll(() => useEstablishmentStore.setState(inicial, true));

describe("Endereço da loja", () => {
  it("CEP que não existe não apaga nem inventa nada", async () => {
    await abrir(salvo);
    fireEvent.changeText(campo("01310-100"), "99999999");
    await waitFor(() => expect(cep).toHaveBeenCalledWith("99999-999"));
    await sumiu(() => screen.queryByText("Buscando endereço pelo CEP..."));
    expect(campo("Rua de exemplo").props.value).toBe("Rua A");
    expect(campo("Cidade").props.value).toBe("São Paulo");
  });

  it("CEP achado preenche rua, bairro, cidade e estado; o número fica", async () => {
    cep.mockResolvedValue({ street: "Av. Paulista", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" });
    await abrir(null);
    fireEvent.changeText(campo("123"), "900");
    fireEvent.changeText(campo("01310-100"), "01310100");
    await waitFor(() => expect(campo("Rua de exemplo").props.value).toBe("Av. Paulista"));
    expect(campo("Bairro").props.value).toBe("Bela Vista");
    expect(campo("123").props.value).toBe("900");
  });

  it("faltando só o número, só ele fica marcado, e nada é gravado", async () => {
    await abrir(salvo);
    fireEvent.changeText(campo("123"), " ");
    salvar();
    expect(alerta).toHaveBeenCalledWith("Endereço incompleto", "Preencha: número.");
    expect(screen.getAllByText("Campo obrigatório")).toHaveLength(1);
    expect(screen.queryByText("CEP inválido")).toBeNull();
    expect(loja.updateAddress).not.toHaveBeenCalled();
  });

  it("editar corrige o mesmo endereço e vai ao Início", async () => {
    await abrir(salvo);
    fireEvent.changeText(campo("123"), "12");
    salvar();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(owner)/dashboard"));
    expect(loja.updateAddress).toHaveBeenCalledWith("e1", "a1", expect.objectContaining({ street: "Rua A", number: "12", zipCode: "01310100" }));
    expect(loja.addAddress).not.toHaveBeenCalled();
  });

  it("salvo sem ponto no mapa: diz que a loja não aparece por perto", async () => {
    loja.addAddress.mockResolvedValue({ locationStatus: "UNRESOLVED" });
    await abrir(null);
    preencher();
    salvar();
    await waitFor(() =>
      expect(avisar).toHaveBeenCalledWith(
        expect.objectContaining({ mensagem: expect.stringContaining("não aparece para quem busca por perto") })
      )
    );
  });

  it("se a leitura da abertura falhou, confere antes de salvar e corrige o que já existe", async () => {
    loja.fetchEstablishmentById.mockRejectedValueOnce(new Error("sem rede")).mockResolvedValueOnce({ address: salvo });
    renderWithProvider(<AddressScreen />);
    await waitFor(() => expect(loja.fetchEstablishmentById).toHaveBeenCalledTimes(1));
    preencher();
    salvar();
    await waitFor(() => expect(loja.updateAddress).toHaveBeenCalledWith("e1", "a1", expect.objectContaining({ street: "Rua B" })));
    expect(loja.addAddress).not.toHaveBeenCalled();
  });

  it("se a conferência também falha, avisa e não grava", async () => {
    loja.fetchEstablishmentById.mockRejectedValue(new Error("sem rede"));
    renderWithProvider(<AddressScreen />);
    preencher();
    salvar();
    await waitFor(() => expect(alerta).toHaveBeenCalledWith("Erro", expect.any(String)));
    expect(loja.addAddress).not.toHaveBeenCalled();
    expect(loja.updateAddress).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
