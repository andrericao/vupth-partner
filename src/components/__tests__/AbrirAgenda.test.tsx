import { render, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AbrirAgenda } from "../AbrirAgenda";
import type { DiaDaAgenda } from "@lib/agendaAberta";

const dia = (date: string, extra: Partial<DiaDaAgenda> = {}): DiaDaAgenda => ({
  date, closed: false, opens: "09:00:00", closes: "18:00:00", storeOpen: true, openedByMe: false, agendaReleased: true, ...extra,
});
const hoje = new Date(2026, 10, 1);

describe("AbrirAgenda", () => {
  it("marca dias, abre so os marcados e recarrega", async () => {
    const dias = [dia("2026-11-02"), dia("2026-11-03"), dia("2026-11-04", { openedByMe: true }), dia("2026-11-05", { storeOpen: false })];
    const buscar = jest.fn().mockResolvedValue(dias);
    const abrir = jest.fn().mockResolvedValue(undefined);
    render(<AbrirAgenda hoje={hoje} buscar={buscar} abrir={abrir} repetir={jest.fn()} />);
    fireEvent.press(await screen.findByTestId("agenda-dot-2026-11-02", {}, { timeout: 5000 }));
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-04")); // ja aberto: nao marca
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-05")); // loja fechada: nao marca
    fireEvent.press(screen.getByText("Abrir 1 dia"));
    await waitFor(() => expect(abrir).toHaveBeenCalledWith([dias[0]]));
    expect(await screen.findByText("Dias abertos.")).toBeTruthy();
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("dia aberto sem agenda disponivel avisa que so chegam solicitacoes", async () => {
    const buscar = jest.fn().mockResolvedValue([dia("2026-11-02", { openedByMe: true, agendaReleased: false })]);
    render(<AbrirAgenda hoje={hoje} buscar={buscar} abrir={jest.fn()} repetir={jest.fn()} />);
    expect(await screen.findByTestId("agenda-so-solicitacoes")).toBeTruthy();
  });

  it("sem aviso quando a agenda esta disponivel ou o dia nao foi aberto", async () => {
    const buscar = jest.fn().mockResolvedValue([
      dia("2026-11-02", { openedByMe: true }),
      dia("2026-11-03", { agendaReleased: false }),
    ]);
    render(<AbrirAgenda hoje={hoje} buscar={buscar} abrir={jest.fn()} repetir={jest.fn()} />);
    await screen.findByTestId("abrir-agenda");
    expect(screen.queryByTestId("agenda-so-solicitacoes")).toBeNull();
  });

  it("repete a agenda padrao para a janela toda", async () => {
    const repetir = jest.fn().mockResolvedValue(undefined);
    render(<AbrirAgenda hoje={hoje} buscar={jest.fn().mockResolvedValue([dia("2026-11-02")])} abrir={jest.fn()} repetir={repetir} />);
    fireEvent.press(await screen.findByText("Repetir a minha agenda padrão"));
    await waitFor(() => expect(repetir).toHaveBeenCalledWith("2026-11-01", "2026-11-30"));
    expect(await screen.findByText("Agenda padrão aberta para o mês.")).toBeTruthy();
  });

  it("tudo ou nada: se a API recusar, mostra o erro e nao marca como aberto", async () => {
    const abrir = jest.fn().mockRejectedValue({ response: { status: 400, data: {} } });
    render(<AbrirAgenda hoje={hoje} buscar={jest.fn().mockResolvedValue([dia("2026-11-02")])} abrir={abrir} repetir={jest.fn()} />);
    fireEvent.press(await screen.findByTestId("agenda-dot-2026-11-02"));
    fireEvent.press(screen.getByText("Abrir 1 dia"));
    expect(await screen.findByText(/Não foi possível abrir a agenda/)).toBeTruthy();
  });

  it("falha ao carregar avisa", async () => {
    render(<AbrirAgenda hoje={hoje} buscar={jest.fn().mockRejectedValue(new Error("x"))} abrir={jest.fn()} repetir={jest.fn()} />);
    expect(await screen.findByText("Não foi possível carregar a sua agenda.")).toBeTruthy();
  });

  it("mostra um mes inteiro, busca so o mes visivel e a seta anda pela janela de um ano", async () => {
    const buscar = jest.fn(async (from: string) =>
      from.startsWith("2026-11") ? [dia("2026-11-02")] : [dia("2026-12-01")]
    );
    render(<AbrirAgenda hoje={hoje} buscar={buscar} abrir={jest.fn()} repetir={jest.fn()} />);
    expect(await screen.findByText("Novembro de 2026")).toBeTruthy();
    expect(buscar).toHaveBeenLastCalledWith("2026-11-01", "2026-11-30");
    expect(await screen.findByTestId("agenda-dot-2026-11-30")).toBeTruthy();
    fireEvent.press(screen.getByTestId("agenda-mes-anterior")); // ja no primeiro: fica
    expect(screen.getByText("Novembro de 2026")).toBeTruthy();
    fireEvent.press(screen.getByTestId("agenda-mes-seguinte"));
    expect(await screen.findByText("Dezembro de 2026")).toBeTruthy();
    expect(buscar).toHaveBeenLastCalledWith("2026-12-01", "2026-12-31");
    expect(await screen.findByTestId("agenda-dot-2026-12-01")).toBeTruthy();
    for (let i = 0; i < 12; i++) fireEvent.press(screen.getByTestId("agenda-mes-seguinte"));
    expect(await screen.findByText("Novembro de 2027")).toBeTruthy(); // ultimo da janela: fica
    fireEvent.press(screen.getByTestId("agenda-mes-anterior"));
    expect(await screen.findByText("Outubro de 2027")).toBeTruthy();
  });

  it("tocar de novo desmarca o dia selecionado", async () => {
    const abrir = jest.fn();
    render(<AbrirAgenda hoje={hoje} buscar={jest.fn().mockResolvedValue([dia("2026-11-02")])} abrir={abrir} repetir={jest.fn()} />);
    const dot = await screen.findByTestId("agenda-dot-2026-11-02");
    fireEvent.press(dot);
    expect(screen.getByText("Abrir 1 dia")).toBeTruthy();
    expect(screen.getByLabelText("Dia 2, selecionado para abrir")).toBeTruthy();
    fireEvent.press(screen.getByTestId("agenda-dot-2026-11-02"));
    expect(screen.getByText("Abrir os dias marcados")).toBeTruthy();
    expect(screen.getByLabelText("Dia 2, para abrir")).toBeTruthy();
  });

  it("aberto e selecionado tem cores diferentes; hoje tem contorno; legenda com uma linha por cor", async () => {
    const ontem = new Date(2026, 10, 3);
    const buscar = jest.fn().mockResolvedValue([
      dia("2026-11-03"),
      dia("2026-11-04", { openedByMe: true }),
      dia("2026-11-05"),
      dia("2026-11-06", { storeOpen: false }),
    ]);
    render(<AbrirAgenda hoje={ontem} buscar={buscar} abrir={jest.fn()} repetir={jest.fn()} />);
    fireEvent.press(await screen.findByTestId("agenda-dot-2026-11-05"));
    const fundo = (id: string) => screen.getByTestId(id).props.style.backgroundColor;
    expect(fundo("agenda-dot-2026-11-04")).not.toEqual(fundo("agenda-dot-2026-11-05"));
    expect(screen.getByTestId("agenda-dot-2026-11-03").props.style.borderWidth).toBe(2);
    expect(screen.getByLabelText("Dia 3, hoje, para abrir")).toBeTruthy();
    expect(screen.getByLabelText("Dia 2, já passou")).toBeTruthy();
    expect(screen.getByLabelText("Dia 4, aberto")).toBeTruthy();
    expect(screen.getByLabelText("Dia 6, indisponível")).toBeTruthy();
    for (const e of ["passado", "hoje", "aberto", "selecionado", "livre", "indisponivel"]) {
      expect(screen.getByTestId(`agenda-legenda-${e}`)).toBeTruthy();
    }
  });
});
