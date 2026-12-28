import { fireEvent, waitFor } from "@testing-library/react-native";
import { HorarioDeHoje } from "@components/HorarioDeHoje";
import type { DiaDeHoje } from "@lib/abrirHoje";
import { renderWithProvider } from "../../test-utils/renderWithProvider";

const GUARDADO: DiaDeHoje = {
  fechado: true,
  horario: { de: "09:00", ate: "18:00" },
  almoco: { de: "12:00", ate: "13:00" },
  jantar: null,
};

const montar = (dia: DiaDeHoje | Error = GUARDADO, onAbrir = jest.fn().mockResolvedValue(undefined)) => {
  const buscar = dia instanceof Error ? jest.fn().mockRejectedValue(dia) : jest.fn().mockResolvedValue(dia);
  return { ...renderWithProvider(<HorarioDeHoje onVoltar={jest.fn()} onAbrir={onAbrir} buscar={buscar} />), onAbrir };
};

// A primeira montagem do arquivo passa dos 5 s com o PC carregado.
jest.setTimeout(20000);

describe("HorarioDeHoje (DEC-476)", () => {
  it("abre vazia e travada; cada Repetir preenche só o seu", async () => {
    const t = montar();
    const repetir = await t.findByText("Repetir 09:00 às 18:00");
    expect(t.getByTestId("hoje-horario-de").props.value).toBe("");
    fireEvent.press(t.getByTestId("hoje-abrir"));
    expect(t.onAbrir).not.toHaveBeenCalled();

    fireEvent.press(repetir);
    expect(t.queryByTestId("hoje-almoco-de")).toBeNull();
    fireEvent.press(t.getByText("Repetir 12:00 às 13:00"));
    expect(t.getByTestId("hoje-almoco-ate").props.value).toBe("13:00");

    fireEvent.press(t.getByTestId("hoje-abrir"));
    await waitFor(() =>
      expect(t.onAbrir).toHaveBeenCalledWith({
        horario: { de: "09:00", ate: "18:00" },
        almoco: { de: "12:00", ate: "13:00" },
        jantar: null,
      })
    );
  });

  it("primeira vez (ou sem resposta): sem Repetir, dá para digitar", async () => {
    const t = montar(new Error("rede"));
    fireEvent.changeText(t.getByTestId("hoje-horario-de"), "0800");
    fireEvent.changeText(t.getByTestId("hoje-horario-ate"), "1200");
    expect(t.queryByText(/Repetir/)).toBeNull();
    fireEvent.press(t.getByTestId("hoje-abrir"));
    await waitFor(() => expect(t.onAbrir).toHaveBeenCalled());
    expect(t.onAbrir.mock.calls[0][0].horario).toEqual({ de: "08:00", ate: "12:00" });
  });

  it("refeição ligada em branco trava; desligar destrava", async () => {
    const t = montar();
    fireEvent.press(await t.findByTestId("hoje-repetir-horario"));
    fireEvent(t.getByTestId("hoje-jantar"), "valueChange", true);
    fireEvent.press(t.getByTestId("hoje-abrir"));
    expect(t.onAbrir).not.toHaveBeenCalled();
    fireEvent(t.getByTestId("hoje-jantar"), "valueChange", false);
    fireEvent.press(t.getByTestId("hoje-abrir"));
    await waitFor(() => expect(t.onAbrir).toHaveBeenCalled());
  });

  it("horário errado mostra o motivo; depois da meia-noite, diz que fecha amanhã", () => {
    const t = montar();
    fireEvent.changeText(t.getByTestId("hoje-horario-de"), "1800");
    fireEvent.changeText(t.getByTestId("hoje-horario-ate"), "1800");
    expect(t.getByTestId("hoje-erro").props.children).toBe("A abertura e o fechamento não podem ser iguais.");
    expect(t.queryByTestId("hoje-fecha-amanha")).toBeNull();
    fireEvent.changeText(t.getByTestId("hoje-horario-ate"), "0200");
    expect(t.getByText("Fecha amanhã, às 02:00.")).toBeTruthy();
    expect(t.queryByTestId("hoje-erro")).toBeNull();
  });

  it("recusa do servidor aparece e some ao mexer", async () => {
    const t = montar(GUARDADO, jest.fn().mockRejectedValue(new Error("O horário de fechamento de hoje já passou")));
    fireEvent.press(await t.findByTestId("hoje-repetir-horario"));
    fireEvent.press(t.getByTestId("hoje-abrir"));
    expect(await t.findByText("O horário de fechamento de hoje já passou")).toBeTruthy();
    fireEvent.changeText(t.getByTestId("hoje-horario-ate"), "2300");
    expect(t.queryByTestId("hoje-erro")).toBeNull();
  });
});
