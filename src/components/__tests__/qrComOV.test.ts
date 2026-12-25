import { CORRECAO_COM_V, LARGURA_DO_V } from "../QrDoLink";

// Sem tipos publicados: a biblioteca vem junto com a do QR do app.
const QRCode = jest.requireActual("qrcode");
const { lerQr } = jest.requireActual("../../test-utils/lerQr");

// DEC-537: o V no centro cobre parte do QR. Aqui se troca todo quadradinho de um quadrado que contem
// o V e o contorno (mais do que ele cobre, e nenhum acerta por sorte); o Pix lido tem de ser o mesmo.
const LADO = LARGURA_DO_V * 1.25;
function estragarCentro(qr: any, lado: number) {
  const n = qr.modules.size;
  const de = Math.floor((n * (1 - lado)) / 2);
  const ate = Math.ceil((n * (1 + lado)) / 2) - 1;
  for (let l = de; l <= ate; l++) for (let c = de; c <= ate; c++) qr.modules.data[l * n + c] ^= 1;
  return qr;
}
const criar = (valor: string, nivel: string) => QRCode.create(valor, { errorCorrectionLevel: nivel });

const campo = (id: string, v: string) => id + String(v.length).padStart(2, "0") + v;
const pix = (chave: string, nome: string, txid: string) =>
  campo("00", "01") +
  campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave)) +
  "52040000530398654" + "0532.90" + "5802BR" + campo("59", nome) + campo("60", "SAO PAULO") +
  campo("62", campo("05", txid)) + "6304ABCD";

const CASOS: [string, string][] = [
  ["telefone", pix("+5511999990000", "JOAO", "***")],
  ["e-mail", pix("joao.barbeiro@example.com", "JOAO DA SILVA", "A1B2C3D4E5")],
  ["chave aleatoria", pix("123e4567-e89b-42d3-a456-426614174000", "MARIA APARECIDA DE SOUZA", "A".repeat(25))],
  ["o maior possivel", pix("x".repeat(65) + "@example.com", "N".repeat(25), "Z9".repeat(12) + "Z")],
];

describe("QR do Pix com o V (DEC-537)", () => {
  it.each(CASOS)("%s: com o V no centro, le o mesmo Pix", (_nome, valor) => {
    expect(lerQr(criar(valor, CORRECAO_COM_V))).toBe(valor);
    expect(lerQr(estragarCentro(criar(valor, CORRECAO_COM_V), LADO))).toBe(valor);
  });

  it("o teste sabe reprovar: um V grande demais nao da para ler", () => {
    expect(lerQr(estragarCentro(criar(CASOS[1][1], CORRECAO_COM_V), 0.6))).toBeNull();
  });
});
