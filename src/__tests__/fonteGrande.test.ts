import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

/**
 * Fonte do aparelho ampliada (faltas-de-teste-da-varredura). O app honra o ajuste do aparelho, entao
 * caixa com altura cravada corta o texto. Aqui se varre toda tela e componente: caixa com texto usa
 * `min-h`, que no tamanho padrao desenha igual. O NwButton descarta a altura fixa sozinho.
 */
const RAIZ = path.resolve(__dirname, "../..");
// Lugar da foto da loja: 192 de altura para uma linha de texto.
const LIBERADAS = [/h-48 rounded-xl[^>]*>\s*<Text[^>]*>Sem foto/];

function telas(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(pasta, e.name);
    if (e.isDirectory()) return e.name === "__tests__" || e.name === "test-utils" ? [] : telas(p);
    return e.name.endsWith(".tsx") && !e.name.includes(".test.") ? [p] : [];
  });
}

const ehTexto = (tag: string) => /(Text|Input)$/.test(tag);

export function caixasQueCortam(fonte: string): string[] {
  const sf = ts.createSourceFile("t.tsx", fonte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const achadas: string[] = [];
  const temTexto = (no: ts.Node): boolean =>
    !!ts.forEachChild(no, (f) =>
      ((ts.isJsxOpeningElement(f) || ts.isJsxSelfClosingElement(f)) && ehTexto(f.tagName.getText())) || temTexto(f)
        ? true
        : undefined
    );
  const visitar = (no: ts.Node): void => {
    if (ts.isJsxElement(no) || ts.isJsxSelfClosingElement(no)) {
      const abre = ts.isJsxElement(no) ? no.openingElement : no;
      const tag = abre.tagName.getText();
      const props = abre.attributes.properties.filter(ts.isJsxAttribute);
      const classe = props.find((p) => p.name.getText() === "className")?.getText() ?? "";
      const estilo = props.find((p) => p.name.getText() === "style")?.getText() ?? "";
      const cravada = /(?<![\w-])h-(\[|\d)/.test(classe) || /(?<!\w)height:\s*\d/.test(estilo);
      if (cravada && !tag.endsWith("Button") && (ehTexto(tag) || (ts.isJsxElement(no) && temTexto(no)))) {
        if (!LIBERADAS.some((l) => l.test(no.getText()))) {
          achadas.push(`linha ${sf.getLineAndCharacterOfPosition(abre.getStart()).line + 1}: <${tag}>`);
        }
      }
    }
    ts.forEachChild(no, visitar);
  };
  visitar(sf);
  return achadas;
}

describe("fonte grande do aparelho", () => {
  it("nenhuma caixa com texto tem altura cravada", () => {
    const arquivos = [...telas(path.join(RAIZ, "app")), ...telas(path.join(RAIZ, "src"))];
    expect(arquivos.length).toBeGreaterThan(50);
    const erros = arquivos.flatMap((a) =>
      caixasQueCortam(fs.readFileSync(a, "utf8")).map((e) => `${path.relative(RAIZ, a)} ${e}`)
    );
    expect(erros).toEqual([]);
  });

  it("Fila: titulo e Adicionar cliente quebram a linha quando nao cabem lado a lado", () => {
    const fila = fs.readFileSync(path.join(RAIZ, "app/(professional)/queue.tsx"), "utf8");
    const antes = fila.slice(0, fila.indexOf('title="Adicionar cliente"'));
    expect(antes.slice(antes.lastIndexOf("<View"))).toContain("flex-row flex-wrap");
  });

  it.each([
    ["altura cravada na classe", `<View className="px-2 h-6"><Text>1</Text></View>`, 1],
    ["altura cravada no estilo", `<View style={{ height: 24 }}><Text>1</Text></View>`, 1],
    ["texto dentro de outra caixa", `<View className={\`h-6 \${x}\`}><View><Text>1</Text></View></View>`, 1],
    ["altura minima", `<View className="min-h-6"><Text>1</Text></View>`, 0],
    ["caixa sem texto", `<View className="h-6 w-6"><Icone /></View>`, 0],
    ["NwButton", `<NwButton className="h-9" title="Ok" />`, 0],
  ])("a varredura: %s", (_caso, jsx, quantas) => {
    expect(caixasQueCortam(`const x = 1; const T = () => ${jsx};`)).toHaveLength(quantas);
  });
});
