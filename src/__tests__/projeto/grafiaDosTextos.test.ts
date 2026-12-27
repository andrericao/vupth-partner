import fs from "fs";
import path from "path";
import * as ts from "typescript";

const RAIZ = path.resolve(__dirname, "../../..");
const PASTAS = ["app", "src"];

// GRAFIA DOS TEXTOS (GUIA_DE_TEXTO.md §6).
//
// "Não almocar" ficou meses no botão da pergunta da refeição, e a mesma frase
// servia para a Janta: "passa do horário do janta". O texto de tela foi escrito
// ao lado de comentários em ASCII (hábito do projeto) e herdou a falta de
// acento; revisão nenhuma pega, porque em ASCII a frase "parece" certa. O que
// pega é proibir, no código que roda, cada forma errada já encontrada.
//
// Os comentários ficam de fora de propósito: eles citam o texto errado para
// explicar o conserto, e proibir a STRING no arquivo inteiro obrigaria a
// reescrever o comentário.

const ERROS: [errado: string, certo: string][] = [
  ['"Não almocar"', '"Não almoçar"'],
  ["horário do ${nome", "um texto sem artigo (a Janta é feminina)"],
  ['"Duracao', '"Duração'],
  ["a duracao em minutos", "a duração em minutos"],
  ['"Disponivel"', '"Disponível"'],
  ['"Indisponivel"', '"Indisponível"'],
  ['"Depilacao"', '"Depilação"'],
  ['"Aplicacao de botox"', '"Aplicação de botox"'],
  ['"Hidratacao capilar"', '"Hidratação capilar"'],
  ['"Corte a maquina"', '"Corte a máquina"'],
  ['"Drenagem linfatica"', '"Drenagem linfática"'],
];

// Palavras que so existem com acento, em qualquer texto com mais de uma palavra (a de uma so pode ser chave).
const SEM_ACENTO =
  /(?<![\w/@.-])(\w+(cao|coes)|nao|voce|tambem|almoco|preco|precos|servicos?|horarios?|proxim[oa]s?|necessari[oa]s?|obrigatori[oa]s?|possivel|disponivel|disponiveis|usuari[oa]s?|proprietario|relatorios?|periodo|historico|numero|codigo|endereco|politica de|sobrepoe)(?![\w/.-])/i;

/** Os textos do codigo (JSX, aspas e crases), sem comentarios nem classes. */
function textosSemAcento(fonte: string, nome: string): string[] {
  const tipo = nome.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(nome, fonte, ts.ScriptTarget.Latest, true, tipo);
  const achados: string[] = [];
  const visitar = (no: ts.Node): void => {
    const ehPedaco = ts.isTemplateHead(no) || ts.isTemplateMiddle(no) || ts.isTemplateTail(no);
    if (ts.isJsxText(no) || ts.isStringLiteralLike(no) || ehPedaco) {
      const texto = no.text.trim().replace(/\s+/g, " ");
      if (texto.includes(" ") && SEM_ACENTO.test(texto)) achados.push(`${nome}: ${texto}`);
    }
    ts.forEachChild(no, visitar);
  };
  visitar(sf);
  return achados;
}

function arquivosDeCodigo(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      return entrada.name === "__tests__" || entrada.name === "node_modules" ? [] : arquivosDeCodigo(caminho);
    }
    return /\.(ts|tsx)$/.test(entrada.name) ? [caminho] : [];
  });
}

function semComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("grafia dos textos que aparecem na tela", () => {
  const codigo = PASTAS.flatMap((pasta) => arquivosDeCodigo(path.join(RAIZ, pasta))).map(
    (arquivo) => [path.relative(RAIZ, arquivo), semComentarios(fs.readFileSync(arquivo, "utf8"))] as const,
  );

  it("encontra o código a varrer (a varredura não passa por vazio)", () => {
    expect(codigo.length).toBeGreaterThan(50);
  });

  it("nenhum texto tem palavra que perdeu o acento", () => {
    const arquivos = PASTAS.flatMap((pasta) => arquivosDeCodigo(path.join(RAIZ, pasta))).filter((a) => !a.includes("test-utils"));
    const achados = arquivos.flatMap((a) => textosSemAcento(fs.readFileSync(a, "utf8"), path.relative(RAIZ, a)));
    expect(achados).toEqual([]);
  });

  it("a varredura acha o erro e ignora comentario e palavra solta", () => {
    expect(textosSemAcento('const a = "almoco / janta";', "a.ts")).toHaveLength(1);
    expect(textosSemAcento("const a = <Text>Politica de preco</Text>;", "a.tsx")).toHaveLength(1);
    expect(textosSemAcento('// o servico nao abre\nconst a = "servico";', "a.ts")).toEqual([]);
  });

  it.each(ERROS)("nenhum texto diz %s (o certo é %s)", (errado) => {
    const achados = codigo.filter(([, texto]) => texto.includes(errado)).map(([arquivo]) => arquivo);
    expect(achados).toEqual([]);
  });
});
