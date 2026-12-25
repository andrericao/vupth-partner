// fuso-da-loja (DEC-519): a loja tem o seu fuso (nome, como America/Manaus). Marcacoes sao
// instantes; horario de funcionamento e hora local da loja. A tela mostra a hora da LOJA e, so
// quando o relogio do celular marca outra, a do celular tambem.
//
// "Mesmo fuso" e a mesma diferenca para o UTC naquele instante, nao o mesmo nome: Manaus e Cuiaba
// tem nomes diferentes e a mesma hora.

/** O que vale quando o Backend nao manda o campo (versao antiga). */
export const FUSO_PADRAO = "America/Sao_Paulo";

type Instante = Date | string | number | null | undefined;
type Partes = { dia: string; hora: string; minutos: number };

const formatos = new Map<string, Intl.DateTimeFormat>();
const pad = (n: number) => String(n).padStart(2, "0");

/** Um formatador por fuso: criar um a cada linha de lista pesa. Nome que o aparelho nao conhece = padrao. */
function formatoDe(fuso: string | null | undefined): Intl.DateTimeFormat {
  const nome = fuso || FUSO_PADRAO;
  const pronto = formatos.get(nome);
  if (pronto) return pronto;
  let novo: Intl.DateTimeFormat;
  try {
    novo = new Intl.DateTimeFormat("en-US", {
      timeZone: nome, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    novo = nome === FUSO_PADRAO ? new Intl.DateTimeFormat("en-US") : formatoDe(FUSO_PADRAO);
  }
  formatos.set(nome, novo);
  return novo;
}

function ler(instante: Instante): Date | null {
  if (instante === null || instante === undefined || instante === "") return null;
  const d = new Date(instante);
  return Number.isNaN(d.getTime()) ? null : d;
}

const partesDoRelogio = (utc: Date): Partes => ({
  dia: utc.toISOString().slice(0, 10),
  hora: `${pad(utc.getUTCHours())}:${pad(utc.getUTCMinutes())}`,
  minutos: utc.getUTCHours() * 60 + utc.getUTCMinutes(),
});

/** Quantos minutos a loja esta a frente do UTC naquele instante (Brasilia = -180). */
export function deslocamentoDaLoja(instante: Date, fuso: string | null | undefined): number {
  const p: Record<string, number> = {};
  for (const { type, value } of formatoDe(fuso).formatToParts(instante)) p[type] = Number(value);
  // Meia-noite sai "24" em alguns aparelhos.
  const parede = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute);
  return Math.round((parede - Math.floor(instante.getTime() / 60000) * 60000) / 60000);
}

const somar = (d: Date, minutos: number) => new Date(d.getTime() + minutos * 60000);

/** Dia (YYYY-MM-DD), hora (HH:MM) e minutos do dia no relogio da loja. */
export function naLoja(instante: Instante, fuso: string | null | undefined): Partes | null {
  const d = ler(instante);
  return d ? partesDoRelogio(somar(d, deslocamentoDaLoja(d, fuso))) : null;
}

/** O mesmo, no relogio do celular. */
export function noCelular(instante: Instante): Partes | null {
  const d = ler(instante);
  return d ? partesDoRelogio(somar(d, -d.getTimezoneOffset())) : null;
}

/** O celular marca a mesma hora que a loja naquele instante? */
export function mesmaHoraDaLoja(instante: Instante, fuso: string | null | undefined): boolean {
  const d = ler(instante);
  return !d || deslocamentoDaLoja(d, fuso) === -d.getTimezoneOffset();
}

/** "10:00"; com o celular em outra hora, "10:00 (horário da loja) · 09:00 no seu celular". */
export function horaComFuso(instante: Instante, fuso: string | null | undefined): string | null {
  const loja = naLoja(instante, fuso);
  if (!loja) return null;
  if (mesmaHoraDaLoja(instante, fuso)) return loja.hora;
  return `${loja.hora} (horário da loja) · ${noCelular(instante)!.hora} no seu celular`;
}

/** O instante (ISO) em que o relogio da loja marca esse dia e hora. null se a data nao existe. */
export function instanteNaLoja(dia: string, hora: string, fuso: string | null | undefined): string | null {
  const parede = new Date(`${dia}T${hora}:00Z`);
  if (Number.isNaN(parede.getTime()) || parede.toISOString().slice(0, 10) !== dia) return null;
  // A diferenca depende do instante (horario de verao): estima e confere uma vez.
  const estimado = somar(parede, -deslocamentoDaLoja(parede, fuso));
  return somar(parede, -deslocamentoDaLoja(estimado, fuso)).toISOString();
}

/** Horario de funcionamento ("09:00", hora da loja) no dia dado, com a do celular quando difere. */
export function horarioDaLojaComFuso(dia: string, hora: string, fuso: string | null | undefined): string {
  return horaComFuso(instanteNaLoja(dia, hora, fuso), fuso) ?? hora;
}

/** "24/12/2026 10:00" no dia e na hora da loja; com o celular em outra hora, as duas. */
export function dataEHoraComFuso(instante: Instante, fuso: string | null | undefined): string {
  const loja = naLoja(instante, fuso);
  if (!loja) return "";
  const [ano, mes, dia] = loja.dia.split("-");
  return `${dia}/${mes}/${ano} ${horaComFuso(instante, fuso)}`;
}

/**
 * O relogio da loja agora. O "esta na hora" da refeicao compara com ele, e nao com o do celular:
 * a refeicao das 12:00 e 12:00 na loja.
 */
export function agoraNaLoja(fuso: string | null | undefined, agora: Date = new Date()): Partes {
  return naLoja(agora, fuso)!;
}

/** Hora fixa de todo dia ("12:00", hora da loja), com a do celular quando difere hoje. */
export function horaFixaComFuso(hora: string, fuso: string | null | undefined, agora: Date = new Date()): string {
  return horarioDaLojaComFuso(agoraNaLoja(fuso, agora).dia, hora, fuso);
}

/**
 * De uma hora a outra: "08:00–12:00"; com o celular em outra hora, "08:00–12:00 (horário da loja) ·
 * 09:00–13:00 no seu celular". Sem o fim, `semFim` ("agora"). null sem o inicio.
 */
export function faixaComFuso(
  de: Instante,
  ate: Instante,
  fuso: string | null | undefined,
  { entre = "–", semFim = "agora" }: { entre?: string; semFim?: string } = {}
): string | null {
  const loja = naLoja(de, fuso);
  if (!loja) return null;
  const naParede = `${loja.hora}${entre}${naLoja(ate, fuso)?.hora ?? semFim}`;
  if (mesmaHoraDaLoja(de, fuso)) return naParede;
  return `${naParede} (horário da loja) · ${noCelular(de)!.hora}${entre}${noCelular(ate)?.hora ?? semFim} no seu celular`;
}

/** O dia de hoje da loja, como `Date` a meia-noite do celular: para calendario e janelas de dias. */
export function hojeDaLoja(fuso: string | null | undefined, agora: Date = new Date()): Date {
  const [ano, mes, dia] = agoraNaLoja(fuso, agora).dia.split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}

/** i-do-fuso (DEC-524): os nomes que nao saem certos do proprio nome do fuso (acento). Igual ao Client. */
const CIDADE_DO_FUSO: Record<string, string> = {
  "America/Noronha": "Fernando de Noronha",
  "America/Araguaina": "Araguaína",
  "America/Belem": "Belém",
  "America/Maceio": "Maceió",
  "America/Santarem": "Santarém",
  "America/Sao_Paulo": "São Paulo",
  "America/Cuiaba": "Cuiabá",
  "America/Eirunepe": "Eirunepé",
};

/** "America/Manaus", -240 -> "Manaus (UTC−4)"; sem nome de cidade, so "UTC−4". */
export function nomeDoFuso(fuso: string | null | undefined, minutos: number): string {
  const abs = Math.abs(minutos);
  const resto = abs % 60 ? `:${pad(abs % 60)}` : "";
  const utc = minutos === 0 ? "UTC" : `UTC${minutos < 0 ? "−" : "+"}${Math.floor(abs / 60)}${resto}`;
  if (!fuso?.includes("/")) return utc;
  return `${CIDADE_DO_FUSO[fuso] ?? fuso.slice(fuso.lastIndexOf("/") + 1).replace(/_/g, " ")} (${utc})`;
}

/** O texto do "i": o fuso da loja e o do celular naquele instante. */
export function textoDosFusos(
  instante: Date,
  fuso: string | null | undefined,
  doCelular: string | undefined = new Intl.DateTimeFormat().resolvedOptions().timeZone
): string {
  // Nome que o aparelho nao conhece: a conta usou o padrao, entao o texto diz o padrao.
  const daLoja = formatoDe(fuso).resolvedOptions().timeZone ?? FUSO_PADRAO;
  const loja = nomeDoFuso(daLoja, deslocamentoDaLoja(instante, fuso));
  return `Fuso da loja: ${loja}.\nFuso do seu celular: ${nomeDoFuso(doCelular, -instante.getTimezoneOffset())}.`;
}
