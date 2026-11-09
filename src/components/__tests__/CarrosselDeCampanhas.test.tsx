import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { fireEvent, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProvider } from "../../test-utils/renderWithProvider";
import { CarrosselDeCampanhas, ESPACO_DO_CARROSSEL } from "../CarrosselDeCampanhas";
import type { Campanha } from "@lib/campanhas";

const c = (id: string, name: string): Campanha => ({ id, name, type: "REFERRAL_BONUS", value_amount: 5 });

// promocoes-em-secoes: sem a API de verdade nos testes, ninguem participa de nada.
const NENHUMA = () => Promise.resolve([] as string[]);

const comQuery = (ui: React.ReactElement) =>
  renderWithProvider(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
  );

describe("CarrosselDeCampanhas", () => {
  it("sem campanha o bloco some inteiro", async () => {
    const listar = jest.fn().mockResolvedValue([]);
    const { queryByTestId } = comQuery(<CarrosselDeCampanhas listar={listar} participo={NENHUMA} />);
    await waitFor(() => expect(listar).toHaveBeenCalled());
    expect(queryByTestId("campanhas-da-home")).toBeNull();
  });

  it("se a chamada falha, some tambem", async () => {
    const listar = jest.fn().mockRejectedValue(new Error("x"));
    const { queryByTestId } = comQuery(<CarrosselDeCampanhas listar={listar} participo={NENHUMA} />);
    await waitFor(() => expect(listar).toHaveBeenCalled());
    expect(queryByTestId("campanhas-da-home")).toBeNull();
  });

  it("mostra o nome de cada campanha e avisa o toque", async () => {
    const listar = jest.fn().mockResolvedValue([c("1", "Compartilhe e ganhe"), c("2", "Acesse os cupons")]);
    const aoTocar = jest.fn();
    const { findByText, getAllByTestId } = comQuery(
      <CarrosselDeCampanhas listar={listar} aoTocar={aoTocar} participo={NENHUMA} />
    );
    await findByText("Compartilhe e ganhe");
    await findByText("Acesse os cupons");
    fireEvent.press(getAllByTestId("campanha-da-home")[1]);
    expect(aoTocar).toHaveBeenCalledWith(expect.objectContaining({ id: "2" }));
  });

  it("campanha-do-card-sem-participar: o toque leva a Promocoes com a campanha aberta", async () => {
    const push = jest.spyOn(router, "push").mockImplementation(() => {});
    const r = comQuery(<CarrosselDeCampanhas listar={jest.fn().mockResolvedValue([c("1", "Teste link")])} participo={NENHUMA} />);
    fireEvent.press(await r.findByTestId("campanha-da-home"));
    expect(push).toHaveBeenCalledWith("/(professional)/promocoes?campanha=1");
    r.unmount();

    const r2 = comQuery(<CarrosselDeCampanhas de="owner" listar={jest.fn().mockResolvedValue([c("1", "Teste link")])} participo={NENHUMA} />);
    fireEvent.press(await r2.findByTestId("campanha-da-home"));
    expect(push).toHaveBeenCalledWith("/(owner)/promocoes?from=owner&campanha=1");
    push.mockRestore();
  });

  // promocoes-em-secoes (Andre, 05/11): o carrossel so mostra as Disponiveis.
  it("a campanha de que ja participa e a encerrada nao entram; falha ao saber de quais participa nao derruba", async () => {
    const listar = jest.fn().mockResolvedValue([
      c("1", "Ja participo"),
      c("2", "Disponivel"),
      { ...c("3", "Velha"), ends_at: "2020-01-01T00:00:00-03:00" },
    ]);
    const r = comQuery(<CarrosselDeCampanhas listar={listar} participo={() => Promise.resolve(["1"])} />);
    await r.findByText("Disponivel");
    expect(r.queryByText("Ja participo")).toBeNull();
    expect(r.queryByText("Velha")).toBeNull();
    r.unmount();

    const r2 = comQuery(
      <CarrosselDeCampanhas listar={jest.fn().mockResolvedValue([c("1", "Ja participo")])} participo={() => Promise.reject(new Error("x"))} />
    );
    expect(await r2.findByText("Ja participo")).toBeTruthy();
  });

  it("card-de-campanha-largura-total: um card so ocupa o bloco todo, menos as margens", async () => {
    const r = comQuery(<CarrosselDeCampanhas listar={jest.fn().mockResolvedValue([c("1", "Teste link")])} participo={NENHUMA} />);
    const bloco = await r.findByTestId("campanhas-da-home");
    fireEvent(bloco, "layout", { nativeEvent: { layout: { width: 400, height: 100, x: 0, y: 0 } } });
    expect(StyleSheet.flatten(r.getByTestId("campanha-da-home-largura").props.style).width).toBe(368);
    r.unmount();

    const r2 = comQuery(
      <CarrosselDeCampanhas listar={jest.fn().mockResolvedValue([c("1", "A"), c("2", "B")])} participo={NENHUMA} />
    );
    fireEvent(await r2.findByTestId("campanhas-da-home"), "layout", {
      nativeEvent: { layout: { width: 400, height: 100, x: 0, y: 0 } },
    });
    expect(StyleSheet.flatten(r2.getAllByTestId("campanha-da-home-largura")[0].props.style).width).toBe(336);
  });

  it("o vao entre os cards e de 12px e o picote sai so de um lado, sem encostar no vizinho", () => {
    expect(ESPACO_DO_CARROSSEL.gap).toBe(12);
    expect(ESPACO_DO_CARROSSEL.paddingHorizontal).toBeGreaterThanOrEqual(12);
  });
});
