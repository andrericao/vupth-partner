import { criarQrComV, desenhoDoQrComV } from "@lib/qrComV";
import { LARGURA_DO_V } from "../QrDoLink";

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
/** Le os quadradinhos do desenho que vai para a tela. */
function lerDesenho(valor: string) {
  const { lado, desenho } = desenhoDoQrComV(valor);
  const qr = criarQrComV(valor);
  const data = qr.modules.data.fill(0);
  for (const [, c, l, q] of desenho.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g))
    data.fill(1, Number(l) * lado + Number(c), Number(l) * lado + Number(c) + Number(q));
  return qr;
}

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
    expect(lerQr(lerDesenho(valor))).toBe(valor);
    expect(lerQr(estragarCentro(lerDesenho(valor), LADO))).toBe(valor);
  });

  it.each(CASOS)("%s: sem quadradinho de alinhamento debaixo do V (versao 14 a 20)", (_nome, valor) => {
    const { version } = criarQrComV(valor);
    expect(version).toBeGreaterThanOrEqual(14);
    expect(version).toBeLessThanOrEqual(20);
    expect(desenhoDoQrComV(valor).cabeV).toBe(true);
  });

  it("codigo que so cabe com o centro ocupado: sai sem o V", () => {
    expect(desenhoDoQrComV("x".repeat(500)).cabeV).toBe(false);
  });

  it("o teste sabe reprovar: um V grande demais nao da para ler", () => {
    expect(lerQr(estragarCentro(criarQrComV(CASOS[1][1]), 0.6))).toBeNull();
  });
});
