import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { CodigoDeInicioModal } from "../CodigoDeInicioModal";

const erro = (data: any) => ({ response: { status: 422, data } });

function montar(iniciar = jest.fn().mockResolvedValue(undefined)) {
  const aoTerminar = jest.fn();
  render(<CodigoDeInicioModal cliente="Ana" iniciar={iniciar} aoTerminar={aoTerminar} />);
  return { iniciar, aoTerminar };
}

// O waitFor espera ate 5 s, o mesmo teto padrao do teste: no PC ocupado o primeiro render estourava.
jest.setTimeout(20000);

describe("CodigoDeInicioModal", () => {
  it("so inicia com 3 digitos e manda o codigo", async () => {
    const { iniciar, aoTerminar } = montar();
    // DEC-398: o nome e "Codigo de atendimento", igual ao app do cliente.
    expect(screen.getByText("Código de atendimento")).toBeTruthy();
    expect(screen.getByText("Peça a Ana o código de atendimento que aparece no app.")).toBeTruthy();
    fireEvent.changeText(screen.getByTestId("codigo-de-inicio-campo"), "0a4");
    fireEvent.press(screen.getByTestId("codigo-de-inicio-iniciar"));
    expect(iniciar).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId("codigo-de-inicio-campo"), "042");
    fireEvent.press(screen.getByTestId("codigo-de-inicio-iniciar"));
    await waitFor(() => expect(aoTerminar).toHaveBeenCalledWith(true), { timeout: 5000 });
    expect(iniciar).toHaveBeenCalledWith({ code: "042" });
  });

  it("cliente sem app inicia sem corpo", async () => {
    const { iniciar, aoTerminar } = montar();
    fireEvent.press(screen.getByTestId("codigo-de-inicio-sem-app"));
    await waitFor(() => expect(aoTerminar).toHaveBeenCalledWith(true), { timeout: 5000 });
    expect(iniciar).toHaveBeenCalledWith(undefined);
  });

  it("codigo errado mostra a mensagem e fica aberto", async () => {
    const { aoTerminar } = montar(jest.fn().mockRejectedValue(erro({ code: "START_CODE_INVALID", message: "Restam 4 tentativas." })));
    fireEvent.changeText(screen.getByTestId("codigo-de-inicio-campo"), "111");
    fireEvent.press(screen.getByTestId("codigo-de-inicio-iniciar"));
    expect(await screen.findByText("Restam 4 tentativas.", {}, { timeout: 5000 })).toBeTruthy();
    expect(aoTerminar).not.toHaveBeenCalled();
  });

  it("bloqueado: so sobra iniciar sem codigo, e nao ha motivo a dar (DEC-441)", async () => {
    const iniciar = jest
      .fn()
      .mockRejectedValueOnce(erro({ code: "START_CODE_LOCKED" }))
      .mockResolvedValueOnce(undefined);
    const { aoTerminar } = montar(iniciar);
    fireEvent.changeText(screen.getByTestId("codigo-de-inicio-campo"), "999");
    fireEvent.press(screen.getByTestId("codigo-de-inicio-iniciar"));
    expect(await screen.findByTestId("codigo-de-inicio-erro", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByTestId("codigo-de-inicio-voltar")).toBeNull();
    fireEvent.press(screen.getByTestId("codigo-de-inicio-sem-codigo-confirmar"));
    await waitFor(() => expect(aoTerminar).toHaveBeenCalledWith(true), { timeout: 5000 });
    expect(iniciar).toHaveBeenLastCalledWith({ without_code: true, without_code_reason: "Sem código" });
  });

  it("iniciar sem codigo avisa que o cliente pode contestar, sem campo nenhum, e da para voltar", () => {
    const { iniciar } = montar();
    fireEvent.press(screen.getByTestId("codigo-de-inicio-sem-codigo"));
    expect(screen.getByText(/Ana será avisado e pode contestar/)).toBeTruthy();
    expect(screen.queryByTestId("codigo-de-inicio-motivo")).toBeNull();
    expect(screen.queryByTestId("codigo-de-inicio-campo")).toBeNull();
    expect(iniciar).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("codigo-de-inicio-voltar"));
    expect(screen.getByTestId("codigo-de-inicio-campo")).toBeTruthy();
  });
});
