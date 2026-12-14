// Ponte para o decode-uri-component 0.5.1 (alertas-de-seguranca, 11/12).
//
// O expo-router usa o query-string 7, que faz `require('decode-uri-component')`
// e chama o resultado como função. Até a 0.2.2 o pacote era CommonJS; a 0.5.1
// (a que corrige os alertas GHSA de negação de serviço) só tem `export default`.
// Transpilado, o `require` devolve `{ default: fn }` e o query-string quebraria
// ao ler parâmetros de rota com `%` inválido.
//
// O metro.config.js e o jest (moduleNameMapper) mandam o nome do pacote para
// cá; aqui o arquivo real é pedido pelo caminho, fora do redirecionamento, e
// devolvido como função. Sai quando o SDK novo trouxer um query-string ESM.
// Travado em src/__tests__/projeto/decodeUriComponent.test.ts.
const real = require("../node_modules/decode-uri-component/index.js");

module.exports = real.default ?? real;
