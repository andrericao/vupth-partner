import type { ComponentType } from "react";
import { fireEvent, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import AparenciaDoDono from "../../app/(owner)/(tabs)/aparencia";
import SistemaDoDono from "../../app/(owner)/(tabs)/sistema";
import TrocarNoDono from "../../app/(owner)/(tabs)/trocar-perfil";
import AparenciaScreen from "../../app/(professional)/aparencia";
import SistemaScreen from "../../app/(professional)/sistema";
import TrocarNoProfissional from "../../app/(professional)/trocar-perfil";
import { renderWithProvider } from "../test-utils/renderWithProvider";

// recursos-sem-teste (DEC-592): a ligacao das telas. O que ha dentro (tema, fonte, atualizacao) tem teste proprio.
const mockRedirect = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: jest.fn() },
  useLocalSearchParams: jest.fn(),
  Redirect: (props: object) => {
    mockRedirect(props);
    return null;
  },
}));
jest.mock("expo-updates", () => ({ runtimeVersion: "1.3.0", channel: "teste", updateId: null, createdAt: null }));

const params = useLocalSearchParams as jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  params.mockReturnValue({});
});

it.each<[string, ComponentType, string, string | undefined, string]>([
  ["Sistema do profissional", SistemaScreen, "check-update", undefined, "/(professional)/settings"],
  ["Sistema do dono", SistemaDoDono, "check-update", "owner", "/(owner)/menu"],
  ["Aparência do profissional", AparenciaScreen, "aparencia-tema", undefined, "/(professional)/settings"],
  ["Aparência do dono", AparenciaDoDono, "aparencia-fonte", "owner", "/(owner)/menu"],
])("%s: mostra o conteúdo e o Voltar leva a quem abriu", (_nome, Tela, conteudo, from, rota) => {
  params.mockReturnValue({ from });
  renderWithProvider(<Tela />);
  expect(screen.getByTestId(conteudo)).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Voltar"));
  expect(router.navigate).toHaveBeenCalledWith(rota);
});

it.each<[string, ComponentType, string]>([
  ["do dono", TrocarNoDono, "/(professional)/queue"],
  ["do profissional", TrocarNoProfissional, "/(owner)/dashboard"],
])("o endereço direto de trocar perfil %s leva ao outro perfil", (_nome, Tela, rota) => {
  renderWithProvider(<Tela />);
  expect(mockRedirect).toHaveBeenCalledWith(expect.objectContaining({ href: rota }));
});
