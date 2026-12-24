import { act, render, screen, fireEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PerfilAtual } from "../PerfilAtual";
import { AvisoDePerfilTrocado } from "../AvisoDePerfilTrocado";
import { VerMinhaFila } from "../VerMinhaFila";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";
import { trocarDePerfil, useTrocaDePerfilStore } from "@store/trocaDePerfil.store";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const com = (roles?: string[]) => useAuthStore.setState({ user: roles ? ({ roles } as never) : null });
const DOIS = ["OWNER", "PROFESSIONAL"];
const metricas = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

beforeEach(() => {
  jest.clearAllMocks();
  useTrocaDePerfilStore.setState({ recemTrocado: null });
});

describe("PerfilAtual (DEC-516)", () => {
  it.each([
    ["dono", "Perfil: proprietário"],
    ["profissional", "Perfil: profissional"],
  ] as const)("com os dois papeis, em %s diz %s", (perfil, texto) => {
    com(DOIS);
    render(<PerfilAtual perfil={perfil} />);
    expect(screen.getByText(texto)).toBeTruthy();
  });

  it.each([[["OWNER"]], [["PROFESSIONAL"]], [undefined]])("com %p nao aparece", (roles) => {
    com(roles);
    render(<PerfilAtual perfil="dono" />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe("a troca e o aviso curto", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("do proprietario vai a fila; o aviso aparece so no perfil novo e some sozinho", () => {
    render(
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDePerfilTrocado perfil="dono" />
        <AvisoDePerfilTrocado perfil="profissional" />
      </SafeAreaProvider>
    );
    expect(screen.queryByTestId("aviso-perfil-trocado")).toBeNull();
    act(() => trocarDePerfil("dono"));
    expect(router.replace).toHaveBeenCalledWith("/(professional)/queue");
    expect(screen.getByText("Agora você está como profissional.")).toBeTruthy();
    expect(screen.queryByText("Agora você está como proprietário.")).toBeNull();
    act(() => jest.advanceTimersByTime(2200));
    expect(screen.queryByTestId("aviso-perfil-trocado")).toBeNull();
  });

  it("do profissional vai ao Inicio do proprietario", () => {
    render(
      <SafeAreaProvider initialMetrics={metricas}>
        <AvisoDePerfilTrocado perfil="dono" />
      </SafeAreaProvider>
    );
    act(() => trocarDePerfil("profissional"));
    expect(router.replace).toHaveBeenCalledWith("/(owner)/dashboard");
    expect(screen.getByText("Agora você está como proprietário.")).toBeTruthy();
  });
});

describe("VerMinhaFila (Filas do proprietario)", () => {
  const fetchMe = jest.fn().mockResolvedValue(undefined);
  const equipe = (n: number) => [{ id: "p1", waiting_list: Array(n).fill({}) }, { id: "p2", waiting_list: [{}, {}, {}] }] as never;
  const souP = (id: string | null) => useProfessionalStore.setState({ professional: id ? ({ id } as never) : null, fetchMe });

  it.each([
    [0, "Ninguém esperando por você"],
    [1, "1 cliente esperando por você"],
    [2, "2 clientes esperando por você"],
  ])("com %i na propria fila diz %s, e o toque abre a fila", (n, texto) => {
    com(DOIS);
    souP("p1");
    render(<VerMinhaFila profissionais={equipe(n)} />);
    expect(screen.getByText(texto)).toBeTruthy();
    fireEvent.press(screen.getByTestId("ver-minha-fila"));
    expect(router.replace).toHaveBeenCalledWith("/(professional)/queue");
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it("quem atende em outra loja ve o botao sem numero", () => {
    com(DOIS);
    souP("p9");
    render(<VerMinhaFila profissionais={equipe(1)} />);
    expect(screen.getByText("Ver minha fila como profissional")).toBeTruthy();
    expect(screen.queryByText(/esperando por você/)).toBeNull();
  });

  it("sem o proprio cadastro carregado, busca", () => {
    com(DOIS);
    souP(null);
    render(<VerMinhaFila profissionais={equipe(1)} />);
    expect(fetchMe).toHaveBeenCalledTimes(1);
  });

  it("quem so e proprietario nao ve o botao nem busca nada", () => {
    com(["OWNER"]);
    souP(null);
    render(<VerMinhaFila profissionais={equipe(1)} />);
    expect(screen.toJSON()).toBeNull();
    expect(fetchMe).not.toHaveBeenCalled();
  });
});
