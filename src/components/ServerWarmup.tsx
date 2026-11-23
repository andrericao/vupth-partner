import { Fragment, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View, Text, useWindowDimensions } from "react-native";
import { NwButton } from "@components/nw/Button";
import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { EASE, MS, movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { dicaDestaAbertura, type DicaDaAbertura } from "@lib/dicasDaAbertura";

// Tela do portao de readiness (ver src/lib/readiness.ts): o app espera a API
// responder antes de liberar login e cadastro. Sem citar servidor, API ou demora
// (abertura-profissional, PAR-10, DEC-40).
//
// Abertura IGUAL a do Client (DEC-238, Andre 21/11), so com as cores do ICONE do
// Partner (DEC-236): fundo `background` (#FFFFFF, o do splash nativo), V do icone
// (o PNG, sem tinta no claro; no escuro, oculto por ora, green), titulo
// `textPrimary`, corpo `textSecondary` e marca-texto `green` + `onGreen`. O layout
// e o do Client, copiado: V grande, parado, com o centro a 22% da altura; a dica a
// 50% da altura, margens de 28, Archivo 800 de 25 (linha de 38) e corpo de 14.
// Sem barra de carregamento (DEC-237).
//
// MINIMO DE 4 s (DEC-232): mesmo com o portao aberto antes, a tela so comeca a sair
// passados 4 s. A dica RESPIRA em laco (escala e opacidade, ease in-out); com
// "reduzir movimento" ligado, nada anima e a saida e imediata (apos os 4 s).
// Uma dica por abertura, sorteada pela rotacao guardada no aparelho; so as do
// mockup aprovado, sem dica de multa ou punicao (DEC-235).

const LOGO_V = require("../../assets/logo-v.png");
const PROPORCAO_DO_LOGO = 256 / 306;
// O splash nativo e um PNG de 1284x2778 com `contain`, e o V nele mede 460 px de
// largura: a escala do `contain` e a menor das duas razoes (a da largura, em pe).
const SPLASH = { largura: 1284, altura: 2778, larguraDoV: 460 };

export function tamanhoDoV(larguraDaTela: number, alturaDaTela: number) {
  const escala = Math.min(larguraDaTela / SPLASH.largura, alturaDaTela / SPLASH.altura);
  const width = Math.round(SPLASH.larguraDoV * escala);
  return { width, height: Math.round(width * PROPORCAO_DO_LOGO) };
}

/** Tempo minimo da abertura (DEC-232): vale mesmo com o servidor quente. */
export const MINIMO_MS = 4000;
/**
 * A respiracao, com os MESMOS numeros e nomes do Client (DEC-238): ciclo de 3,6 s,
 * escala ate 1,04 e opacidade ate 80%. (A B de 1,025 e 90% nao aparecia no celular.)
 */
export const RESPIRACAO = { cicloMs: 3600, escalaMaxima: 1.04, opacidadeMinima: 0.8 };
/** O fade-in da dica (o MS.entrada do Client). */
export const FADE_IN_MS = 450;
/**
 * Marca-texto animado (DEC-239): o fundo se desenha da esquerda para a direita, de 0 a
 * 100% da largura da palavra, como uma caneta; comeca `atrasoMs` depois de a dica
 * aparecer e dura `duracaoMs` (ease-out), uma vez por dica. Reduced-motion: ja inteiro.
 */
export const MARCA_TEXTO = { duracaoMs: 600, atrasoMs: 300 };

/** O LAYOUT da abertura, os mesmos numeros do Client (DEC-238): so as cores mudam. */
export const LAYOUT_DA_ABERTURA = {
  /** Centro do V, como fracao da altura da tela (o V tem o tamanho do V do splash). */
  centroDoV: 0.22,
  /** Topo do bloco da dica, como fracao da altura da tela. */
  topoDaDica: 0.5,
  /** Margem lateral do bloco da dica. */
  margemLateral: 28,
  fonteDoTitulo: "Archivo_800ExtraBold",
  tamanhoDoTitulo: 25,
  alturaDaLinhaDoTitulo: 38,
  tamanhoDoCorpo: 14,
  espacoTituloCorpo: 10,
};

type Props = {
  failed?: boolean;
  onRetry?: () => void;
  /** Portao aberto: passados os 4 s a tela sai e `onSaiu` avisa que ja pode ser trocada. */
  pronto?: boolean;
  onSaiu?: () => void;
};

export function ServerWarmup({ failed, onRetry, pronto = false, onSaiu }: Props) {
  const { width, height } = useWindowDimensions();
  const { escuro, cores } = useTema();
  const v = tamanhoDoV(width, height);
  // O PNG do V e uma forma so, com transparencia: no claro fica como o icone; no
  // escuro (oculto por ora) o V vira green, senao seria forest sobre forest.
  const tinta = escuro ? { tintColor: cores.green } : null;
  const [respiro] = useState(() => new Animated.Value(0));
  const [entradaDica] = useState(() => new Animated.Value(0));
  const [marca] = useState(() => new Animated.Value(0));
  const [saida] = useState(() => new Animated.Value(0));
  const [saindo, setSaindo] = useState(false);
  const [minimo, setMinimo] = useState(false);
  const [dica, setDica] = useState<DicaDaAbertura | null>(null);
  const vivo = useRef(true);
  const aoSair = useRef(onSaiu);

  // O callback e lido na hora de sair, nao na de montar.
  useEffect(() => {
    aoSair.current = onSaiu;
  }, [onSaiu]);

  // Uma dica por abertura: chega quando o armazenamento responder e nunca atrasa a saida.
  useEffect(() => {
    let ativa = true;
    dicaDestaAbertura().then((d) => {
      if (ativa) setDica(d);
    });
    return () => {
      ativa = false;
    };
  }, []);

  // Os 4 s minimos contam da montagem da tela (nao da falha).
  useEffect(() => {
    if (failed) return;
    const t = setTimeout(() => setMinimo(true), MINIMO_MS);
    return () => {
      clearTimeout(t);
      setMinimo(false);
    };
  }, [failed]);

  // A dica entra (fade) e respira em laco, a partir da montagem do laco: so depois de
  // saber se a pessoa pediu para reduzir o movimento. Reduzido: dica parada e inteira.
  useEffect(() => {
    vivo.current = true;
    if (failed || !dica) return;
    let laco: Animated.CompositeAnimation | null = null;
    movimentoReduzido().then((reduzido) => {
      if (!vivo.current) return;
      if (reduzido) {
        entradaDica.setValue(1);
        marca.setValue(1);
        return;
      }
      Animated.timing(entradaDica, { toValue: 1, duration: FADE_IN_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
      // O marca-texto se desenha uma vez por dica, depois do atraso; a largura nao roda no driver nativo.
      marca.setValue(0);
      Animated.timing(marca, { toValue: 1, duration: MARCA_TEXTO.duracaoMs, delay: MARCA_TEXTO.atrasoMs, easing: Easing.out(Easing.ease), useNativeDriver: false }).start();
      const meia = { duration: RESPIRACAO.cicloMs / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true };
      laco = Animated.loop(
        Animated.sequence([Animated.timing(respiro, { ...meia, toValue: 1 }), Animated.timing(respiro, { ...meia, toValue: 0 })])
      );
      laco.start();
    });
    return () => {
      vivo.current = false;
      laco?.stop();
    };
  }, [failed, dica, respiro, entradaDica, marca]);

  // Saida: passados os 4 s e com o portao aberto. A tela some por fade.
  const podeSair = pronto && minimo && !failed;
  useEffect(() => {
    if (!podeSair) return;
    movimentoReduzido().then((reduzido) => {
      if (!vivo.current) return;
      if (reduzido) {
        aoSair.current?.();
        return;
      }
      setSaindo(true);
      Animated.timing(saida, { toValue: 1, duration: MS.saida, easing: EASE.saida, useNativeDriver: true }).start(({ finished }) => {
        if (finished && vivo.current) aoSair.current?.();
      });
    });
  }, [podeSair, saida]);

  // O marca-texto cai na palavra escolhida da frase (`marcada`); sem ela, na ultima.
  const palavras = dica?.titulo.split(" ") ?? [];
  const achada = dica?.marcada ? palavras.indexOf(dica.marcada) : -1;
  const indiceMarcada = achada >= 0 ? achada : palavras.length - 1;

  if (failed) {
    return (
      <View className="flex-1 items-center justify-center bg-vupth-background px-6">
        <View className="items-center gap-6 w-full">
          <Animated.Image
            source={LOGO_V}
            resizeMode="contain"
            accessibilityLabel="Vupth"
            testID="abertura-v"
            style={[v, tinta]}
          />
          <View className="items-center gap-2">
            <Text className="font-heading text-lg text-vupth-textPrimary text-center">Não foi possível abrir o app</Text>
            <Text className="font-body text-sm text-vupth-textSecondary text-center">Confira a sua internet e tente de novo.</Text>
          </View>
          {onRetry && <NwButton title="Tentar de novo" onPress={onRetry} className="self-stretch mt-2" />}
          {/* O commit ja na abertura: e a primeira tela que o Andre ve sem login (commit-visivel, 03/10). */}
          <CommitDoCodigo />
        </View>
      </View>
    );
  }

  return (
    <Animated.View
      testID="abertura"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: cores.background,
          alignItems: "center",
          // Enquanto sai, o toque atravessa: a tela seguinte ja esta montada embaixo.
          pointerEvents: saindo ? "none" : "auto",
          opacity: saida.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        },
      ]}
    >
      {/* O V, parado, grande, na metade de cima (centro a 22% da altura): o do Client. */}
      <Animated.Image
        testID="abertura-v-pulsando"
        accessible
        accessibilityLabel="Vupth, abrindo"
        source={LOGO_V}
        resizeMode="contain"
        style={[v, tinta, { position: "absolute", top: Math.round(height * LAYOUT_DA_ABERTURA.centroDoV - v.height / 2) }]}
      />
      {dica ? (
        <Animated.View
          testID="abertura-dica"
          style={{
            position: "absolute",
            left: LAYOUT_DA_ABERTURA.margemLateral,
            right: LAYOUT_DA_ABERTURA.margemLateral,
            top: Math.round(height * LAYOUT_DA_ABERTURA.topoDaDica),
            opacity: Animated.multiply(
              entradaDica,
              respiro.interpolate({ inputRange: [0, 1], outputRange: [1, RESPIRACAO.opacidadeMinima] }),
            ),
            transform: [{ scale: respiro.interpolate({ inputRange: [0, 1], outputRange: [1, RESPIRACAO.escalaMaxima] }) }],
          }}
        >
          {/* Palavra a palavra, em linha que quebra: o marca-texto e um View (fundo green, folga
              vertical, sem overflow), nao um Text aninhado — a palavra sozinha na 2a linha, com
              acento, nao e cortada em cima. */}
          <View
            testID="abertura-dica-titulo"
            accessible
            accessibilityLabel={dica.titulo}
            style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}
          >
            {palavras.map((palavra, i) =>
              i === indiceMarcada ? (
                <Fragment key={`${palavra}-${i}`}>
                <View
                  testID="abertura-dica-marca"
                  style={{ borderRadius: 4, paddingHorizontal: 4, paddingVertical: 3 }}
                >
                  {/* A "caneta": o fundo green cresce de 0 a 100% da largura atras da palavra, que fica
                      legivel o tempo todo (onGreen sobre o fundo branco da abertura e sobre o green). */}
                  <Animated.View
                    testID="abertura-dica-marca-fundo"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      backgroundColor: cores.green,
                      borderRadius: 4,
                      width: marca.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                    }}
                  />
                  <Text style={{ fontFamily: LAYOUT_DA_ABERTURA.fonteDoTitulo, fontSize: LAYOUT_DA_ABERTURA.tamanhoDoTitulo, lineHeight: LAYOUT_DA_ABERTURA.alturaDaLinhaDoTitulo, color: cores.onGreen }}>
                    {palavra}
                  </Text>
                </View>
                {/* O espaco depois da palavra marcada, fora do marca-texto (a frase segue). */}
                {i < palavras.length - 1 ? (
                  <Text
                    className="text-vupth-textPrimary"
                    style={{ fontFamily: LAYOUT_DA_ABERTURA.fonteDoTitulo, fontSize: LAYOUT_DA_ABERTURA.tamanhoDoTitulo, lineHeight: LAYOUT_DA_ABERTURA.alturaDaLinhaDoTitulo }}
                  >
                    {" "}
                  </Text>
                ) : null}
                </Fragment>
              ) : (
                <Text
                  key={`${palavra}-${i}`}
                  className="text-vupth-textPrimary"
                  style={{ fontFamily: LAYOUT_DA_ABERTURA.fonteDoTitulo, fontSize: LAYOUT_DA_ABERTURA.tamanhoDoTitulo, lineHeight: LAYOUT_DA_ABERTURA.alturaDaLinhaDoTitulo }}
                >
                  {palavra}
                  {" "}
                </Text>
              ),
            )}
          </View>
          {dica.detalhe ? (
            <Text testID="abertura-dica-detalhe" className="text-vupth-textSecondary" style={{ fontSize: LAYOUT_DA_ABERTURA.tamanhoDoCorpo, marginTop: LAYOUT_DA_ABERTURA.espacoTituloCorpo }}>
              {dica.detalhe}
            </Text>
          ) : null}
        </Animated.View>
      ) : null}
      <View style={{ position: "absolute", bottom: 24, left: 24, right: 24 }}>
        <CommitDoCodigo />
      </View>
    </Animated.View>
  );
}
