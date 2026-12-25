import QRCode from "qrcode";

// DEC-537. Nas versoes 7 a 13 do QR ha um quadradinho de alinhamento bem no centro; com o V por cima dele,
// parte dos leitores nao le (achado do Client, medido com zbar). Da 14 a 20 o centro e livre.
const VERSAO_MINIMA = 14;
const ULTIMA_COM_O_CENTRO_LIVRE = 20;

/** O QR que leva o V: correcao H, e a versao que deixa o centro livre. */
export function criarQrComV(valor: string) {
  const menor = QRCode.create(valor, { errorCorrectionLevel: "H" });
  return menor.version >= VERSAO_MINIMA
    ? menor
    : QRCode.create(valor, { errorCorrectionLevel: "H", version: VERSAO_MINIMA });
}

/** O desenho do QR, 1 unidade por quadradinho. `cabeV` = false: codigo longo demais, sai sem o V. */
export function desenhoDoQrComV(valor: string): { lado: number; desenho: string; cabeV: boolean } {
  const { version, modules } = criarQrComV(valor);
  const n = modules.size;
  let desenho = "";
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      if (!modules.data[l * n + c]) continue;
      const de = c;
      while (c + 1 < n && modules.data[l * n + c + 1]) c++;
      const largura = c + 1 - de;
      desenho += `M${de} ${l}h${largura}v1h-${largura}z`;
    }
  }
  return { lado: n, desenho, cabeV: version <= ULTIMA_COM_O_CENTRO_LIVRE };
}
