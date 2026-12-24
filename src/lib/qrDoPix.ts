import { chaveLegivel, TIPOS_DE_CHAVE } from "@lib/pix";

// qr-do-pix-no-profissional (DEC-525): o cliente sem app paga pelo QR no celular do profissional. O
// GET /attendances/{id}/payment ja traz o codigo Pix. A chave por extenso vem em pix_key; enquanto o
// Backend nao a manda ao profissional, sai de dentro do proprio codigo (pode ser a da loja).

export type PixDoAtendimento = {
  codigo: string;
  valor: number;
  cliente: string | null;
  /** null = o codigo nao se deixou ler: mostra so o QR. */
  chave: string | null;
  tipoDaChave: string | null;
  titular: string | null;
};

/** Os campos do codigo Pix (EMV): 2 digitos do nome, 2 do tamanho, o valor. null se nao fecha. */
function campos(texto: string): Record<string, string> | null {
  const achados: Record<string, string> = {};
  let i = 0;
  while (i < texto.length) {
    const cabeca = /^(\d{2})(\d{2})/.exec(texto.slice(i, i + 4));
    if (!cabeca) return null;
    const fim = i + 4 + Number(cabeca[2]);
    if (fim > texto.length) return null;
    achados[cabeca[1]] = texto.slice(i + 4, fim);
    i = fim;
  }
  return achados;
}

/** A chave Pix escrita dentro do copia-e-cola (campo 26, subcampo 01). */
export function chaveDoCodigo(codigo: string): string | null {
  const conta = campos(codigo)?.["26"];
  return (conta && campos(conta)?.["01"]) || null;
}

/** O que a tela do QR mostra; null = sem chave Pix cadastrada: fica so a pergunta, com o valor. */
export function pixDoAtendimento(data: any, cliente: string | null): PixDoAtendimento | null {
  const codigo = data?.pix_copy_paste;
  if (typeof codigo !== "string" || codigo.length === 0) return null;
  const chave: string | null = data.pix_key || chaveDoCodigo(codigo);
  return {
    codigo,
    valor: Number(data.amount ?? 0),
    cliente,
    chave: chave && chaveLegivel(chave, data.key_type),
    tipoDaChave: TIPOS_DE_CHAVE.find((t) => t.tipo === data.key_type)?.rotulo ?? null,
    titular: data.holder_name || null,
  };
}
