// Sentry: o serializer do Metro grava o Debug ID em cada bundle e mapa, que e
// o que o upload (plugin do app.json + SENTRY_AUTH_TOKEN no EAS) usa para
// casar o erro com a linha real.
const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const { withNativeWind } = require("nativewind/metro");

const config = getSentryExpoConfig(__dirname);

config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== "svg");
config.resolver.sourceExts = [...config.resolver.sourceExts, "svg"];

// Variante `/expo` do svg-transformer: ENCADEIA com o transformer padrao do
// Expo (que o css-interop do NativeWind envolve). Sem o `/expo`, o SVG e o
// NativeWind brigariam pelo babelTransformerPath. (Ponto a validar no bundling.)
config.transformer.babelTransformerPath = require.resolve(
  "react-native-svg-transformer/expo"
);

// withNativeWind processa o global.css (via css-interop) SEM tocar no
// babelTransformerPath acima — so adiciona o pipeline de CSS.
const nativeWindConfig = withNativeWind(config, { input: "./global.css" });

// expo-secure-store nao tem implementacao web (o modulo nativo e um objeto
// vazio), e sem ele o app nao autentica no navegador. So no bundle web, resolve
// para o substituto em web-shims/. iOS e Android seguem usando o pacote real, e
// o codigo-fonte nao muda — os testes continuam mockando "expo-secure-store".
// Encadeia DEPOIS do withNativeWind para nao perder o resolver dele.
const path = require("path");
const defaultResolveRequest = nativeWindConfig.resolver.resolveRequest;

nativeWindConfig.resolver.resolveRequest = (context, moduleName, platform) => {
  // decode-uri-component 0.5.1 é só ESM e o query-string 7 o pede com
  // require: em todas as plataformas, passa pela ponte em shims/.
  if (moduleName === "decode-uri-component") {
    return {
      type: "sourceFile",
      filePath: path.resolve(__dirname, "shims/decode-uri-component.js"),
    };
  }
  if (platform === "web" && moduleName === "expo-secure-store") {
    return {
      type: "sourceFile",
      filePath: path.resolve(__dirname, "web-shims/expo-secure-store.js"),
    };
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = nativeWindConfig;
