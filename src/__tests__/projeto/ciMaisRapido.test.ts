import fs from "fs";
import path from "path";

// ci-mais-rapido (DEC-206): o repositorio ficou privado e o Actions conta minutos.
const ci = fs.readFileSync(path.resolve(__dirname, "../../../.github/workflows/ci.yml"), "utf8");

describe("ci-mais-rapido", () => {
  it("um run por branch: pushes em sequencia cancelam o anterior", () => {
    expect(ci).toContain("group: ci-${{ github.ref }}");
    expect(ci).toContain("cancel-in-progress: true");
  });

  it("o PR dev -> main nao repete o lint e o teste que o push da dev ja provou", () => {
    expect(ci).toContain("if: github.event_name != 'pull_request' || github.head_ref != 'dev'");
  });

  it("no push da dev o jest roda sem cobertura (o pre-push ja aplicou o piso); nos outros, com", () => {
    expect(ci).toContain(
      "COBERTURA: ${{ !(github.event_name == 'push' && github.ref == 'refs/heads/dev') && '--coverage' || '' }}",
    );
    expect(ci).toContain("npm test -- --ci $COBERTURA --bail");
    const prePush = fs.readFileSync(path.resolve(__dirname, "../../../.githooks/pre-push"), "utf8");
    expect(prePush).toContain("npm test -- --ci --coverage");
  });

  it("o cache do jest passa de um run para o outro", () => {
    expect(ci).toContain("--cacheDirectory .jest-cache");
    expect(ci).toMatch(/uses: actions\/cache@v\d+\n\s+with:\n\s+path: \.jest-cache/);
    expect(ci).toContain("cache: npm");
  });
});
