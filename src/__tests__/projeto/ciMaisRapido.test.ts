import fs from "fs";
import path from "path";

// ci-mais-rapido (DEC-206): o repositorio ficou privado e o Actions conta minutos.
const ci = fs.readFileSync(path.resolve(__dirname, "../../../.github/workflows/ci.yml"), "utf8");

describe("ci-mais-rapido", () => {
  it("um run por branch: pushes em sequencia cancelam o anterior", () => {
    expect(ci).toContain("group: ci-${{ github.ref }}");
    expect(ci).toContain("cancel-in-progress: true");
  });

  it("fluxo-pr-por-item (DEC-276): o teste roda no PR para a dev e no push da main; nao no push da dev nem no PR dev -> main", () => {
    expect(ci).toContain("(github.event_name == 'pull_request' && github.head_ref != 'dev') ||");
    expect(ci).toContain("(github.event_name == 'push' && github.ref != 'refs/heads/dev')");
    expect(ci).toMatch(/pull_request:\n\s+branches: \[dev, main\]/);
  });

  it("o OTA da dev sai com o teste pulado (o PR provou); vermelho nunca publica", () => {
    expect(ci).toContain("always() && github.event_name == 'push' &&");
    expect(ci).toContain("(needs.lint-and-test.result == 'success' ||");
    expect(ci).toContain("(needs.lint-and-test.result == 'skipped' && github.ref == 'refs/heads/dev'))");
  });

  it("o jest roda com cobertura, no CI e no pre-push, pelo mesmo script (DEC-286)", () => {
    const script = fs.readFileSync(path.resolve(__dirname, "../../../tools/testes-ci.sh"), "utf8");
    expect(script).toContain("npx jest --ci --coverage --bail");
    expect(ci).toContain("run: bash tools/testes-ci.sh");
    const prePush = fs.readFileSync(path.resolve(__dirname, "../../../.githooks/pre-push"), "utf8");
    expect(prePush).toContain("bash tools/testes-ci.sh");
  });

  it("o cache do jest passa de um run para o outro", () => {
    expect(fs.readFileSync(path.resolve(__dirname, "../../../tools/testes-ci.sh"), "utf8")).toContain("--cacheDirectory /tmp/jest-cache");
    expect(ci).toMatch(/uses: actions\/cache@v\d+\n\s+with:\n\s+path: \/tmp\/jest-cache/);
  });

  it("o .gitignore volta ao do build instalado: ele entra no fingerprint (runtime do OTA)", () => {
    const gi = fs.readFileSync(path.resolve(__dirname, "../../../.gitignore"), "utf8");
    expect(gi).not.toContain(".jest-cache");
    expect(ci).toContain("cache: npm");
  });
});
