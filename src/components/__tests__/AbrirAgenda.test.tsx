import { configure, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AbrirAgenda } from "../AbrirAgenda";
import type { DiaDaAgenda } from "@lib/agendaAberta";

// Maquina carregada: a primeira montagem passa do 1 s padrao (25/12).
jest.setTimeout(30000);
configure({ asyncUtilTimeout: 8000 });

// abertura-de-agenda-por-calendario (DEC-467): 1 de 2 Selecionar dias, 2 de 2 Definicao de horarios.
const dia = (date: string, extra: Partial<DiaDaAgenda> = {}): DiaDaAgenda => ({
  date, closed: false, opens: "09:00:00", closes: "18:00:00", storeOpen: true, openedByMe: false, agendaReleased: false, ...extra,
});
const hoje = new Date(2026, 10, 1);

type Mocks = { buscar: jest.Mock; abrir: jest.Mock; repetir: jest.Mock; perguntar: jest.Mock; avisarImpl: jest.Mock };

function montar(over: Partial<Mocks> & { hoje?: Date } = {}) {
  const props = {
    hoje,
    buscar: jest.fn().mockResolvedValue([dia("2026-11-02"), dia("2026-11-03")]),
    abrir: jest.fn().mockResolvedValue(undefined),
    repetir: jest.fn().mockResolvedValue(undefined),
    perguntar: jest.fn().mockResolvedValue(true),
    avisarImpl: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  render(<AbrirAgenda {...props} />);
  return props;
}

async function irAoPasso2(datas: string[]) {
  for (const d of datas) fireEvent.press(await screen.findByTestId(`agenda-dot-${d}`));
  fireEvent.press(screen.getByTestId("abrir-agenda-seguinte"));
  await screen.findByText("2 de 2 · Definição de horários");
}

describe("AbrirAgenda — 1 de 2 · Selecionar dias", () => {
  it("comeca no passo 1, com a ajuda e a legenda de tres cores", async () => {
    montar();
    expect(await screen.findByText("1 de 2 · Selecionar dias")).toBeTruthy();
    expect(screen.getByText("Clique nas datas para selecionar.")).toBeTruthy();
    expect(screen.getByText("Liberado")).toBeTruthy();
    expect(screen.getByText("Não liberado")).toBeTruthy();
    expect(screen.getByText("Selecionado")).toBeTruthy();
  });

  it("toque marca e desmarca; loja fechada e passado nao respondem; liberado responde", async () => {
    montar({
      hoje: new Date(2026, 10, 3),
      buscar: jest.fn().mockResolvedValue([
        dia("2026-11-02"), dia("2026-11-03"), dia("2026-11-04", { openedByMe: true }), dia("2026-11-05", { storeOpen: false }),
      ]),
    });
    const d3 = await screen.findByTestId("agenda-dot-2026-11-03");
    expect(d3.props.accessibilityLabel).toBe("Dia 3, não liberado");
    fireEvent.press(d3);
    expect(screen.getByTestId("agenda-dot-2026-11-03").props.accessibilityLabel).toBe("Dia 3, selecionado");
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-03"));
    expect(screen.getByTestId("agenda-dot-2026-11-03").props.accessibilityLabel).toBe("Dia 3, não liberado");
    expect(screen.getByTestId("agenda-dot-2026-11-04").props.accessibilityLabel).toBe("Dia 4, liberado");
    expect(screen.getByTestId("agenda-dot-2026-11-04").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByTestId("agenda-dot-2026-11-05").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("agenda-dot-2026-11-02").props.accessibilityLabel).toBe("Dia 2, indisponível");
  });

  it("Seguinte sem nenhum dia avisa e fica no passo 1", async () => {
    const p = montar();
    fireEvent.press(await screen.findByTestId("abrir-agenda-seguinte"));
    await waitFor(() =>
      expect(p.avisarImpl).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Nenhum dia selecionado" }))
    );
    expect(screen.getByText("1 de 2 · Selecionar dias")).toBeTruthy();
  });

  it("trocar de mes nao desmarca: a escolha vale entre os meses", async () => {
    const buscar = jest.fn(async (from: string) =>
      from.startsWith("2026-11") ? [dia("2026-11-02")] : [dia("2026-12-01")]
    );
    const p = montar({ buscar });
    fireEvent.press(await screen.findByTestId("agenda-dot-2026-11-02"));
    fireEvent.press(screen.getByTestId("agenda-mes-seguinte"));
    await waitFor(() =>
      expect(screen.getByTestId("agenda-dot-2026-12-01").props.accessibilityLabel).toBe("Dia 1, não liberado")
    );
    fireEvent.press(screen.getByTestId("agenda-dot-2026-12-01"));
    fireEvent.press(screen.getByTestId("abrir-agenda-seguinte"));
    await screen.findByText("2 de 2 · Definição de horários");
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    await waitFor(() => expect(p.abrir).toHaveBeenCalled());
    expect(p.abrir.mock.calls[0][0].map((d: DiaDaAgenda) => d.date)).toEqual(["2026-11-02", "2026-12-01"]);
  });

  it("dia liberado pela semana diz Liberado e segue podendo ser tocado; hoje com a loja aberta tambem diz (DEC-456)", async () => {
    montar({
      buscar: jest.fn().mockResolvedValue([
        dia("2026-11-01", { agendaReleased: true, closed: true, opens: null, closes: null }),
        dia("2026-11-02", { agendaReleased: true }),
      ]),
    });
    const d2 = await screen.findByTestId("agenda-dot-2026-11-02");
    expect(d2.props.accessibilityLabel).toBe("Dia 2, liberado");
    expect(screen.getByTestId("agenda-dot-2026-11-01").props.accessibilityLabel).toBe("Dia 1, liberado");
    fireEvent.press(d2);
    expect(screen.getByTestId("agenda-dot-2026-11-02").props.accessibilityLabel).toBe("Dia 2, selecionado");
  });

  it("dia ja liberado: o toque leva ao horario atual dele e Salvar muda (DEC-485)", async () => {
    const p = montar({
      buscar: jest.fn().mockResolvedValue([dia("2026-11-02", { openedByMe: true, opens: "10:00:00", closes: "16:00:00" })]),
    });
    expect(screen.queryByTestId("agenda-so-solicitacoes")).toBeNull();
    await irAoPasso2(["2026-11-02"]);
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-02"));
    expect(screen.getByLabelText("Segunda, 02/11 abre").props.value).toBe("10:00");
    fireEvent.changeText(screen.getByLabelText("Segunda, 02/11 fecha"), "1900");
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    await waitFor(() =>
      expect(p.abrir).toHaveBeenCalledWith([expect.objectContaining({ date: "2026-11-02", opens: "10:00", closes: "19:00" })])
    );
  });

  it("repete a agenda padrao do mes", async () => {
    const p = montar();
    fireEvent.press(await screen.findByText("Repetir a minha agenda padrão"));
    await waitFor(() => expect(p.repetir).toHaveBeenCalledWith("2026-11-01", "2026-11-30"));
    expect(await screen.findByText("Agenda padrão aberta para o mês.")).toBeTruthy();
  });

  it("repetir que falha mostra o erro", async () => {
    montar({ repetir: jest.fn().mockRejectedValue({ response: { status: 400, data: {} } }) });
    fireEvent.press(await screen.findByText("Repetir a minha agenda padrão"));
    expect(await screen.findByText(/Não foi possível abrir a agenda/)).toBeTruthy();
  });

  it("falha ao carregar avisa", async () => {
    montar({ buscar: jest.fn().mockRejectedValue(new Error("x")) });
    expect(await screen.findByText("Não foi possível carregar a sua agenda.")).toBeTruthy();
  });

  it("a seta anda pela janela de um ano e para nas pontas", async () => {
    const buscar = jest.fn().mockResolvedValue([]);
    montar({ buscar });
    expect(await screen.findByText("Novembro de 2026")).toBeTruthy();
    fireEvent.press(screen.getByTestId("agenda-mes-anterior"));
    expect(screen.getByText("Novembro de 2026")).toBeTruthy();
    for (let i = 0; i < 13; i++) fireEvent.press(screen.getByTestId("agenda-mes-seguinte"));
    expect(await screen.findByText("Novembro de 2027")).toBeTruthy();
    fireEvent.press(screen.getByTestId("agenda-mes-seguinte"));
    expect(screen.getByText("Novembro de 2027")).toBeTruthy();
  });
});

describe("AbrirAgenda — 2 de 2 · Definição de horários", () => {
  it("so os dias escolhidos respondem; o toque abre o card do dia com o horario de sempre", async () => {
    montar();
    await irAoPasso2(["2026-11-02"]);
    expect(screen.getByTestId("agenda-dot-2026-11-03").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("agenda-dot-2026-11-03").props.accessibilityLabel).toBe("Dia 3, fora da seleção");
    expect(screen.queryByTestId("agenda-card-do-dia")).toBeNull();
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-02"));
    expect(screen.getByText("Segunda, 02/11")).toBeTruthy();
    expect(screen.getByText("Horário deste dia")).toBeTruthy();
    expect(screen.getByLabelText("Segunda, 02/11 abre").props.value).toBe("09:00");
    expect(screen.getByLabelText("Segunda, 02/11 fecha").props.value).toBe("18:00");
  });

  it("Salvar confirma e libera com o horario proprio do dia; depois volta ao passo 1 e recarrega", async () => {
    const p = montar();
    await irAoPasso2(["2026-11-02", "2026-11-03"]);
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-03"));
    fireEvent.changeText(screen.getByLabelText("Terça, 03/11 abre"), "1000");
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    await waitFor(() => expect(p.abrir).toHaveBeenCalled());
    expect(p.perguntar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: "Liberar a agenda?",
        mensagem: expect.stringContaining("Horário próprio: Terça, 03/11 (10:00 às 18:00)"),
        confirmar: "Liberar",
      })
    );
    expect(p.abrir.mock.calls[0][0]).toEqual([
      expect.objectContaining({ date: "2026-11-02", opens: "09:00", closes: "18:00" }),
      expect.objectContaining({ date: "2026-11-03", opens: "10:00", closes: "18:00" }),
    ]);
    await waitFor(() =>
      expect(p.avisarImpl).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Agenda liberada" }))
    );
    expect(await screen.findByText("1 de 2 · Selecionar dias")).toBeTruthy();
    expect(p.buscar).toHaveBeenCalledTimes(2);
  });

  it("Revisar na confirmacao nao libera", async () => {
    const p = montar({ perguntar: jest.fn().mockResolvedValue(false) });
    await irAoPasso2(["2026-11-02"]);
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    await waitFor(() => expect(p.perguntar).toHaveBeenCalled());
    expect(p.abrir).not.toHaveBeenCalled();
    expect(screen.getByText("2 de 2 · Definição de horários")).toBeTruthy();
  });

  it("horario mal digitado avisa, abre o dia e nao libera", async () => {
    const p = montar();
    await irAoPasso2(["2026-11-02"]);
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-02"));
    fireEvent.changeText(screen.getByLabelText("Segunda, 02/11 fecha"), "25");
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    await waitFor(() =>
      expect(p.avisarImpl).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Horário inválido" }))
    );
    expect(p.abrir).not.toHaveBeenCalled();
    expect(await screen.findByText("Use HH:MM, ex.: 08:00")).toBeTruthy();
  });

  it("a API recusa: mostra o erro e fica no passo 2", async () => {
    montar({ abrir: jest.fn().mockRejectedValue({ response: { status: 400, data: {} } }) });
    await irAoPasso2(["2026-11-02"]);
    fireEvent.press(screen.getByTestId("abrir-agenda-salvar"));
    expect(await screen.findByText(/Não foi possível liberar a agenda/)).toBeTruthy();
    expect(screen.getByText("2 de 2 · Definição de horários")).toBeTruthy();
  });

  it("Voltar retorna ao passo 1 com os dias ainda marcados", async () => {
    montar();
    await irAoPasso2(["2026-11-02"]);
    fireEvent.press(screen.getByTestId("abrir-agenda-voltar"));
    expect(await screen.findByText("1 de 2 · Selecionar dias")).toBeTruthy();
    expect(screen.getByTestId("agenda-dot-2026-11-02").props.accessibilityLabel).toBe("Dia 2, selecionado");
  });
});
