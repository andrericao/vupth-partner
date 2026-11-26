import { renderWithProvider as render } from "../../test-utils/renderWithProvider";
import { DICAS_DO_VUPTH, DicasDoVupth } from "../DicasDoVupth";

// As promessas do parceiro sairam da abertura (que agora e generica, ver
// dicasDaAbertura) e passaram a viver aqui: Perfil → Dicas do Vupth.
describe("DicasDoVupth", () => {
  it("traz as tres promessas do parceiro, com a do cliente que ve a espera por ultimo", () => {
    expect(DICAS_DO_VUPTH.map((d) => d.titulo)).toEqual([
      "Gerencie sua loja, profissionais e agenda",
      "Atenda clientes e organize sua fila",
      "Seu cliente vê quanto tempo falta para ser atendido",
    ]);
  });

  it("cada dica tem um corpo que explica o que o app faz", () => {
    DICAS_DO_VUPTH.forEach((d) => {
      expect(d.corpo.length).toBeGreaterThan(40);
      expect(d.icone).toBeTruthy();
    });
  });

  it("fechado nao desenha a tela; aberto mostra as tres", () => {
    const fechado = render(<DicasDoVupth visivel={false} onFechar={() => {}} />);
    expect(fechado.queryByTestId("dicas-do-vupth")).toBeNull();
    const aberto = render(<DicasDoVupth visivel onFechar={() => {}} />);
    expect(aberto.getAllByTestId("dica-do-vupth")).toHaveLength(3);
  });
});
