import { fireEvent, render, screen } from "@testing-library/react-native";
import { InfoDoFuso } from "../InfoDoFuso";
import { nomeDoFuso, textoDosFusos } from "@lib/fusoDaLoja";
import { avisar } from "@lib/confirmar";

jest.setTimeout(20000);
jest.mock("@lib/confirmar", () => ({ avisar: jest.fn().mockResolvedValue(undefined) }));

const DEZ = "2026-12-24T13:00:00Z";

// O relogio dos testes e o de Brasilia (fusoDosTestes).
describe("InfoDoFuso (DEC-524 e 527)", () => {
  it("mesma hora: nao aparece, nem com outro nome de fuso, nem sem o campo", () => {
    for (const fuso of ["America/Sao_Paulo", "America/Bahia", null, undefined]) {
      render(<InfoDoFuso instante={DEZ} fuso={fuso} />);
      expect(screen.queryByTestId("info-do-fuso")).toBeNull();
      screen.unmount();
    }
  });

  it("horas diferentes: aparece e, no toque, diz os dois fusos", () => {
    render(<InfoDoFuso instante={DEZ} fuso="America/Manaus" />);
    fireEvent.press(screen.getByTestId("info-do-fuso"));
    expect(avisar).toHaveBeenCalledWith({
      titulo: "Fuso horário",
      mensagem: "Fuso da loja: Manaus (UTC−4).\nFuso do seu celular: São Paulo (UTC−3).",
    });
  });

  it("sem instante, vale agora", () => {
    render(<InfoDoFuso fuso="America/Noronha" />);
    expect(screen.getByTestId("info-do-fuso")).toBeTruthy();
  });
});

describe("os nomes", () => {
  it("cidade com acento, com espaco, sem cidade e com minutos", () => {
    expect(nomeDoFuso("America/Noronha", -120)).toBe("Fernando de Noronha (UTC−2)");
    expect(nomeDoFuso("America/Rio_Branco", -300)).toBe("Rio Branco (UTC−5)");
    expect(nomeDoFuso("Asia/Kolkata", 330)).toBe("Kolkata (UTC+5:30)");
    expect(nomeDoFuso("UTC", 0)).toBe("UTC");
    expect(nomeDoFuso(undefined, -180)).toBe("UTC−3");
  });

  it("fuso que o aparelho nao conhece: diz o padrao, que e o da conta", () => {
    expect(textoDosFusos(new Date(DEZ), "Lua/Cratera", "America/Manaus")).toContain("Fuso da loja: São Paulo (UTC−3).");
  });
});
