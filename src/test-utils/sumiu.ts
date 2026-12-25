import { waitFor } from "@testing-library/react-native";

/**
 * Espera o elemento sair da tela: `await sumiu(() => screen.queryByText("Salvar"))`.
 * `expect(elemento).toBeNull()` dentro do waitFor nao serve: enquanto o elemento ainda esta na tela, o
 * jest escreve a arvore inteira dele na mensagem do erro, o que leva segundos e gasta a espera toda.
 */
export const sumiu = (buscar: () => unknown) => waitFor(() => expect(buscar() === null).toBe(true));
