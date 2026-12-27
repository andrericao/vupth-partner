import { api } from "@lib/api";
import {
  antesDeTrabalhar,
  buscarHoje,
  buscarHojeDaLoja,
  conferirHoje,
  corpoDeHoje,
  fechaAmanha,
  mensagemDoDiaFechado,
  type DiaDeHoje,
  type PedidoDeHoje,
} from "@lib/abrirHoje";

jest.mock("@lib/api", () => ({ api: { get: jest.fn() } }));

const f = (de: string, ate: string) => ({ de, ate });
const pedido = (p: Partial<PedidoDeHoje> = {}): PedidoDeHoje => ({
  horario: f("09:00", "18:00"), almoco: null, jantar: null, ...p,
});
const hoje = (fechado: boolean): DiaDeHoje => ({ fechado, horario: null, almoco: null, jantar: null });

describe("buscarHoje", () => {
  it("lê o dia e corta os segundos da hora", async () => {
    (api.get as jest.Mock).mockResolvedValue({
      data: {
        closed_today: true,
        last_hours: { opens: "09:00:00", closes: "18:00:00" },
        last_lunch: { start: "12:00", end: "13:00" },
        last_dinner: null,
      },
    });
    expect(await buscarHoje()).toEqual({
      fechado: true, horario: f("09:00", "18:00"), almoco: f("12:00", "13:00"), jantar: null,
    });
    expect(api.get).toHaveBeenCalledWith("/professional/me/hours/today");
  });

  it("resposta vazia: dia normal, nada a repetir", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: null });
    expect(await buscarHoje()).toEqual(hoje(false));
  });

  it("loja 24 h (abertura igual ao fechamento): sem Repetir, que a tela recusaria", async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { closed_today: true, last_hours: { opens: "00:00", closes: "00:00" } } });
    expect((await buscarHojeDaLoja("e1")).horario).toBeNull();
    expect((await buscarHoje()).horario).toBeNull();
  });
});

describe("corpoDeHoje", () => {
  it("refeição desligada vai null", () => {
    expect(corpoDeHoje(pedido({ almoco: f("12:00", "13:00") }))).toEqual({
      opens: "09:00", closes: "18:00", lunch: { start: "12:00", end: "13:00" }, dinner: null,
    });
  });
});

describe("conferirHoje", () => {
  const FORA = "precisa caber no horário de funcionamento.";
  it.each<[string, Partial<PedidoDeHoje>, boolean, string | null]>([
    ["só o funcionamento", {}, true, null],
    ["em branco: trava sem acusar erro", { horario: f("", "") }, false, null],
    ["hora que não existe", { horario: f("09:00", "25:00") }, false, null],
    ["fecha na hora em que abre", { horario: f("09:00", "09:00") }, false, "A abertura e o fechamento não podem ser iguais."],
    ["fecha depois da meia-noite", { horario: f("18:00", "02:00") }, true, null],
    ["jantar que atravessa a meia-noite", { horario: f("18:00", "02:00"), jantar: f("23:30", "00:30") }, true, null],
    ["jantar na madrugada, dentro do expediente", { horario: f("18:00", "02:00"), jantar: f("01:00", "02:00") }, true, null],
    ["jantar depois de fechar, na madrugada", { horario: f("18:00", "02:00"), jantar: f("01:30", "02:30") }, false, `O jantar ${FORA}`],
    ["almoço ao meio-dia numa loja que abre à noite", { horario: f("18:00", "02:00"), almoco: f("12:00", "13:00") }, false, `O almoço ${FORA}`],
    ["refeições cruzadas na madrugada", { horario: f("18:00", "02:00"), almoco: f("23:30", "00:30"), jantar: f("00:00", "01:00") }, false, "O almoço e o jantar não podem se cruzar."],
    ["almoço sem o funcionamento: trava sem acusar", { horario: f("", ""), almoco: f("12:00", "13:00") }, false, null],
    ["refeição ligada e em branco", { almoco: f("", "") }, false, null],
    ["refeição na borda do horário", { almoco: f("09:00", "10:00"), jantar: f("17:00", "18:00") }, true, null],
    ["almoço antes de abrir", { almoco: f("08:00", "09:30") }, false, `O almoço ${FORA}`],
    ["jantar depois de fechar", { jantar: f("17:30", "18:30") }, false, `O jantar ${FORA}`],
    ["almoço invertido", { almoco: f("13:00", "12:00") }, false, `O almoço ${FORA}`],
    ["refeições cruzadas", { almoco: f("12:00", "13:00"), jantar: f("12:30", "14:00") }, false, "O almoço e o jantar não podem se cruzar."],
    ["uma refeição colada na outra", { almoco: f("12:00", "13:00"), jantar: f("13:00", "14:00") }, true, null],
  ])("%s", (_nome, p, pronto, erro) => {
    expect(conferirHoje(pedido(p))).toEqual({ pronto, erro });
  });
});

describe("fechaAmanha", () => {
  it("só quando a hora de fechar vem antes da de abrir", () => {
    expect(fechaAmanha(f("18:00", "02:00"))).toBe(true);
    expect(fechaAmanha(f("09:00", "18:00"))).toBe(false);
    expect(fechaAmanha(f("18:00", ""))).toBe(false);
  });
});

describe("antesDeTrabalhar", () => {
  const rodar = (fechado: boolean, resposta = true) => {
    const buscar = jest.fn().mockResolvedValue(hoje(fechado));
    const perguntar = jest.fn().mockResolvedValue(resposta);
    return { buscar, perguntar };
  };

  it("dia normal segue sem perguntar", async () => {
    const d = rodar(false);
    expect(await antesDeTrabalhar("indisponivel", "QUEUE", d)).toBe("seguir");
    expect(d.perguntar).not.toHaveBeenCalled();
  });

  it("voltar do intervalo não consulta o dia", async () => {
    const d = rodar(true);
    expect(await antesDeTrabalhar("intervalo", "QUEUE", d)).toBe("seguir");
    expect(d.buscar).not.toHaveBeenCalled();
  });

  it("dia fechado: Abrir hoje abre, Agora não para", async () => {
    const sim = rodar(true, true);
    expect(await antesDeTrabalhar("indisponivel", "QUEUE", sim)).toBe("abrir");
    expect(sim.perguntar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: "Hoje é dia fechado", confirmar: "Abrir hoje", cancelar: "Agora não" })
    );
    expect(await antesDeTrabalhar("indisponivel", "QUEUE", rodar(true, false))).toBe("parar");
  });

  it("o texto segue o modo", () => {
    expect(mensagemDoDiaFechado("QUEUE")).toBe(
      "Se você abrir, os clientes poderão entrar na fila e agendar para hoje."
    );
    expect(mensagemDoDiaFechado("AGENDA_ONLY")).toBe("Se você abrir, os clientes poderão agendar para hoje.");
  });

  it("sem resposta do Backend segue como antes", async () => {
    const buscar = jest.fn().mockRejectedValue(new Error("404"));
    const perguntar = jest.fn();
    expect(await antesDeTrabalhar("indisponivel", "QUEUE", { buscar, perguntar })).toBe("seguir");
    expect(perguntar).not.toHaveBeenCalled();
  });
});
