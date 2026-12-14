import { render } from "@testing-library/react-native";
import { coresDoTema } from "@theme/tema";
import { Doodle } from "../Doodle";
import { EstadoVazio } from "../EstadoVazio";

// figurinha-igual-no-escuro (DEC-341): no estado vazio de Solicitacoes, a figurinha
// fica com as cores do claro tambem no tema escuro; nos outros, segue o tema.
const mockArte = jest.fn((_props: { ink: string; accent: string }) => null);

jest.mock("@hooks/useTema", () => ({
  useTema: () => ({ cores: jest.requireActual("@theme/tema").coresDoTema("escuro") }),
}));

jest.mock("../doodles", () => {
  const real = jest.requireActual("../doodles");
  const DOODLES: Record<string, unknown> = {};
  for (const nome of Object.keys(real.DOODLES)) {
    DOODLES[nome] = { ...real.DOODLES[nome], art: (p: { ink: string; accent: string }) => mockArte(p) };
  }
  return { ...real, DOODLES };
});

const claro = coresDoTema("claro");
const escuro = coresDoTema("escuro");

describe("Doodle sempreClaro (DEC-341)", () => {
  beforeEach(() => mockArte.mockClear());

  it("no escuro, sem a opcao, pinta com as cores do escuro", () => {
    render(<Doodle name="tempo" />);
    expect(mockArte.mock.calls[0][0]).toMatchObject({ ink: escuro.textPrimary, accent: escuro.accentPeach });
  });

  it("no escuro, com a opcao, pinta com as cores do claro", () => {
    render(<Doodle name="tempo" sempreClaro />);
    expect(mockArte.mock.calls[0][0]).toMatchObject({ ink: claro.textPrimary, accent: claro.accentPeach });
  });

  it("o EstadoVazio repassa a opcao ao desenho", () => {
    render(<EstadoVazio doodle="tempo" titulo="t" texto="x" doodleSempreClaro />);
    expect(mockArte.mock.calls[0][0]).toMatchObject({ ink: claro.textPrimary, accent: claro.accentPeach });
  });
});
