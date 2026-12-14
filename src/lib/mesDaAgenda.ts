// agenda-mes-e-ano (Andre, 01/11): a agenda diz a que mes e ano se refere.
// A janela de dias pode cruzar a virada do mes (31 dias a frente), entao o rotulo
// acompanha os dias mostrados: um mes so ("Novembro de 2026"); dois no mesmo ano
// ("Novembro e dezembro de 2026"); dois em anos diferentes
// ("Dezembro de 2026 e janeiro de 2027").
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function partes(iso: string): { ano: number; mes: number } {
  return { ano: Number(iso.slice(0, 4)), mes: Number(iso.slice(5, 7)) - 1 };
}

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function rotuloDoMes(datas: string[]): string | null {
  if (datas.length === 0) return null;
  const ordenadas = [...datas].sort();
  const a = partes(ordenadas[0]);
  const b = partes(ordenadas[ordenadas.length - 1]);
  if (a.ano === b.ano && a.mes === b.mes) return `${capitalizar(MESES[a.mes])} de ${a.ano}`;
  if (a.ano === b.ano) return `${capitalizar(MESES[a.mes])} e ${MESES[b.mes]} de ${a.ano}`;
  return `${capitalizar(MESES[a.mes])} de ${a.ano} e ${MESES[b.mes]} de ${b.ano}`;
}

// calendario-abrir-agenda (Andre, 01/12): o calendario mostra UM mes inteiro
// (do dia 1 ao ultimo) e uma seta troca o mes, so entre os meses da janela.
export type Mes = { ano: number; mes: number };

export function rotuloDeUmMes({ ano, mes }: Mes): string {
  return `${capitalizar(MESES[mes])} de ${ano}`;
}

/** Os meses que a janela `from`..`to` toca, em ordem (ex.: nov e dez). */
export function mesesDaJanela(from: string, to: string): Mes[] {
  const a = partes(from);
  const b = partes(to);
  const meses: Mes[] = [];
  for (let ano = a.ano, mes = a.mes; ano < b.ano || (ano === b.ano && mes <= b.mes); ) {
    meses.push({ ano, mes });
    mes += 1;
    if (mes === 12) {
      mes = 0;
      ano += 1;
    }
  }
  return meses;
}

/**
 * As semanas do mes (domingo a sabado): cada casa e a data ISO ou null (casa
 * vazia antes do dia 1 e depois do ultimo dia).
 */
export function semanasDoMes({ ano, mes }: Mes): (string | null)[][] {
  const p = (n: number) => String(n).padStart(2, "0");
  const primeiro = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const casas: (string | null)[] = Array(primeiro).fill(null);
  for (let d = 1; d <= total; d++) casas.push(`${ano}-${p(mes + 1)}-${p(d)}`);
  while (casas.length % 7 !== 0) casas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < casas.length; i += 7) semanas.push(casas.slice(i, i + 7));
  return semanas;
}
