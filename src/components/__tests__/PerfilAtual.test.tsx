import { render, screen, fireEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { PerfilAtual } from "../PerfilAtual";
import { useAuthStore } from "@store/auth.store";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const com = (roles?: string[]) => useAuthStore.setState({ user: roles ? ({ roles } as never) : null });

beforeEach(() => jest.clearAllMocks());

describe("PerfilAtual (troca-de-perfil, DEC-437)", () => {
  it("dono e profissional, na area do dono: diz o perfil e o Ver fila abre a fila do profissional", () => {
    com(["OWNER", "PROFESSIONAL"]);
    render(<PerfilAtual perfil="dono" />);
    expect(screen.getByText("Você está como dono")).toBeTruthy();
    fireEvent.press(screen.getByText("Ver fila"));
    expect(router.replace).toHaveBeenCalledWith("/(professional)/queue");
  });

  it("na area do profissional, volta para a do dono", () => {
    com(["OWNER", "PROFESSIONAL"]);
    render(<PerfilAtual perfil="profissional" />);
    expect(screen.getByText("Você está como profissional")).toBeTruthy();
    fireEvent.press(screen.getByTestId("trocar-de-perfil"));
    expect(router.replace).toHaveBeenCalledWith("/(owner)/dashboard");
  });

  it("trocar={false}: so diz o perfil", () => {
    com(["OWNER", "PROFESSIONAL"]);
    render(<PerfilAtual perfil="profissional" trocar={false} />);
    expect(screen.getByTestId("perfil-atual-profissional")).toBeTruthy();
    expect(screen.queryByTestId("trocar-de-perfil")).toBeNull();
  });

  it.each([[["OWNER"]], [["PROFESSIONAL"]], [undefined]])("com %p nao aparece", (roles) => {
    com(roles);
    render(<PerfilAtual perfil="dono" />);
    expect(screen.toJSON()).toBeNull();
  });
});
