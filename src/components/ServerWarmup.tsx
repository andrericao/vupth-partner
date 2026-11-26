import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View, Text, useWindowDimensions } from "react-native";
import { NwButton } from "@components/nw/Button";
import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";

// Tela do portao de readiness (ver src/lib/readiness.ts): o app espera a API
// responder antes de liberar login e cadastro. Sem citar servidor, API ou demora
// (abertura-profissional, PAR-10, DEC-40).
//
// ABERTURA SO DE MARCA (DEC-236/247): o V chega da esquerda com rastro, assenta e
// o nome entra logo depois. As frases que giravam aqui sairam: mensagem de produto
// mora no onboarding, que e onde a pessoa tem tempo de ler e escolher. A abertura
// e so a marca e o movimento.
//
// MINIMO DE 1,3 s: o suficiente para a chegada do V e do nome. O portao de readiness
// continua sendo o tempo real; a abertura nao inventa espera.

const LOGO_V = require("../../assets/logo-v.png");
// O PNG do V e espelhado (as linhas de velocidade apontam para a esquerda, entao
// o V "anda" para a direita) e inclinado 10 graus, o mesmo italico do wordmark.
// A inclinacao alarga o arquivo: o glifo ocupa 306 dos 352 px de largura.
const ARQUIVO_DO_V = { largura: 352, altura: 256, larguraDoGlifo: 306 };
// O splash nativo e um PNG de 1284x2778 com `contain`, e o V nele mede 460 px de
// largura: a escala do `contain` e a menor das duas razoes (a da largura, em pe).
const SPLASH = { largura: 1284, altura: 2778, larguraDoV: 460 };

export function tamanhoDoV(larguraDaTela: number, alturaDaTela: number) {
  const escala = Math.min(larguraDaTela / SPLASH.largura, alturaDaTela / SPLASH.altura);
  const glifo = SPLASH.larguraDoV * escala;
  const width = Math.round(glifo * (ARQUIVO_DO_V.largura / ARQUIVO_DO_V.larguraDoGlifo));
  return { width, height: Math.round(width * (ARQUIVO_DO_V.altura / ARQUIVO_DO_V.largura)) };
}

/** Tempo minimo da abertura: a chegada do V e a entrada do nome. */
export const MINIMO_MS = 1300;

/**
 * A CHEGADA do V (motion da abertura): ele entra da esquerda deixando um rastro de
 * 2 fantasmas, assenta e o rastro dissolve. O nome entra logo depois. E a propria
 * rapidez do nome virando movimento — o V nao "aparece", ele chega.
 */
export const CHEGADA = { distancia: 170, duracaoMs: 560, rastro: 3, espacoDoRastro: 26, nomeAtrasoMs: 340, nomeDuracaoMs: 380 };

/**
 * O LAYOUT da abertura, em um lugar so. O desenho e o mesmo nos dois apps (DEC-68,
 * referencia do Partner): bloco de marca centrado — V e nome.
 */
export const LAYOUT_DA_ABERTURA = {
  /** Respiro lateral do bloco. */
  margemLateral: 28,
  /** Distancia entre o V e o nome VUPTH. */
  espacoEntreVupth: 14,
  /** O wordmark "vupth": Archivo 800, minusculo e apertado, como no arquivo de design. */
  fonteDoNome: "Archivo_800ExtraBold",
  tamanhoDoNome: 30,
  espacoDaLetraDoNome: -1.5,
  /** O italico da marca: o V do PNG ja vem inclinado; o wordmark inclina aqui. */
  inclinacaoDoNome: "-10deg",
  /** Lockup HORIZONTAL (tela larga): o V entra como a letra da palavra — "Vupth". */
  tamanhoDoNomeLargo: 36,
  /** Altura do V no lockup horizontal, em relacao ao tamanho da palavra (altura de maiuscula). */
  alturaDoVNoLockup: 0.95,
  /** O V desce ate a linha de base: o Text tem descendente abaixo dela. */
  descidaDoNome: 0.22,
  /** Respiro entre o V e o "upth" no lockup horizontal. */
  espacoNoLockupLargo: 1,
};

type Props = {
  failed?: boolean;
  onRetry?: () => void;
  /** Portao aberto: passados o minimo, a tela sai e `onSaiu` avisa que ja pode ser trocada. */
  pronto?: boolean;
  /** Avisa que a abertura terminou: a cortina (no layout raiz) cobre e revela o app. */
  onSaiu?: () => void;
};

export function ServerWarmup({ failed, onRetry, pronto = false, onSaiu }: Props) {
  const { width, height } = useWindowDimensions();
  const { cores } = useTema();
  const v = tamanhoDoV(width, height);
  const larga = width >= 768;
  // O PNG do V e uma forma so, com transparencia: aqui ele recebe a tinta do texto
  // (forest no claro), porque o V do arquivo do icone e um verde apagado que nao e
  // token da marca. Sem tint, o V saia #2E4C2F.
  const [chegada] = useState(() => new Animated.Value(0));
  const [entradaNome] = useState(() => new Animated.Value(0));
  const [saindo, setSaindo] = useState(false);
  const [minimo, setMinimo] = useState(false);
  const vivo = useRef(true);
  const aoSair = useRef(onSaiu);

  // O callback e lido na hora de sair, nao na de montar.
  useEffect(() => {
    aoSair.current = onSaiu;
  }, [onSaiu]);

  // O V CHEGA da esquerda com rastro e assenta; o nome entra logo depois. Uma vez por
  // abertura. Com movimento reduzido, tudo parado no lugar final.
  useEffect(() => {
    if (failed) return;
    movimentoReduzido().then((reduzido) => {
      if (reduzido) {
        chegada.setValue(1);
        entradaNome.setValue(1);
        return;
      }
      Animated.timing(chegada, {
        toValue: 1,
        duration: CHEGADA.duracaoMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      Animated.timing(entradaNome, {
        toValue: 1,
        duration: CHEGADA.nomeDuracaoMs,
        delay: CHEGADA.nomeAtrasoMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [failed, chegada, entradaNome]);

  // O minimo conta da montagem da tela (nao da falha).
  useEffect(() => {
    if (failed) return;
    const t = setTimeout(() => setMinimo(true), MINIMO_MS);
    return () => {
      clearTimeout(t);
      setMinimo(false);
    };
  }, [failed]);

  // Saida: passado o minimo e com o portao aberto, avisa quem monta a cortina
  // (src/components/CortinaDeMarca.tsx).
  const podeSair = pronto && minimo && !failed;
  useEffect(() => {
    if (!podeSair) return;
    movimentoReduzido().then(() => {
      if (!vivo.current) return;
      setSaindo(true);
      aoSair.current?.();
    });
  }, [podeSair]);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const tamanhoDoNome = larga ? LAYOUT_DA_ABERTURA.tamanhoDoNomeLargo : LAYOUT_DA_ABERTURA.tamanhoDoNome;
  // No lockup horizontal o V acompanha a altura de maiuscula da palavra.
  const vNoLockup = {
    width: Math.round(tamanhoDoNome * LAYOUT_DA_ABERTURA.alturaDoVNoLockup * (352 / 256)),
    height: Math.round(tamanhoDoNome * LAYOUT_DA_ABERTURA.alturaDoVNoLockup),
  };
  // O V em movimento: entra da esquerda e o rastro (fantasmas atras dele) dissolve.
  const chegadaDoV = {
    tintColor: cores.textPrimary,
    opacity: chegada.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateX: chegada.interpolate({ inputRange: [0, 1], outputRange: [-CHEGADA.distancia, 0] }) }],
  };
  const rastroDoV = (tamanho: { width: number; height: number }) =>
    Array.from({ length: CHEGADA.rastro }, (_, idx) => {
      const i = idx + 1;
      return (
        <Animated.Image
          key={`rastro-${i}`}
          accessible={false}
          source={LOGO_V}
          resizeMode="contain"
          style={[
            tamanho,
            {
              position: "absolute",
              tintColor: cores.textPrimary,
              opacity: chegada.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0.16 / i, 0] }),
              transform: [
                {
                  translateX: chegada.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-(CHEGADA.distancia + CHEGADA.espacoDoRastro * i), -CHEGADA.espacoDoRastro * i],
                  }),
                },
              ],
            },
          ]}
        />
      );
    });

  if (failed) {
    return (
      <View className="flex-1 items-center justify-center bg-vupth-background px-6">
        <View className="items-center gap-6 w-full">
          <Animated.Image
            source={LOGO_V}
            resizeMode="contain"
            accessibilityLabel="Vupth"
            testID="abertura-v"
            style={[v, { tintColor: cores.textPrimary }]}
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
          justifyContent: "center",
          // Enquanto sai, o toque atravessa: a tela seguinte ja esta montada embaixo.
          pointerEvents: saindo ? "none" : "auto",
        },
      ]}
    >
      <View
        style={{
          width: "100%",
          maxWidth: 720,
          alignItems: "center",
          paddingHorizontal: LAYOUT_DA_ABERTURA.margemLateral,
        }}
      >
        {/* Bloco de marca: o V do icone e o nome, centrados. */}
        <View style={{ alignItems: "center" }}>
          {larga ? (
            // LOCKUP HORIZONTAL: o V entra como a letra da palavra, na mesma linha do
            // "upth". Em tela larga o bloco deitado ocupa menos altura e le como marca.
            <View testID="abertura-lockup-horizontal" style={{ flexDirection: "row", alignItems: "flex-end" }}>
              <View
                style={{
                  position: "relative",
                  width: vNoLockup.width,
                  height: vNoLockup.height,
                  marginBottom: Math.round(tamanhoDoNome * LAYOUT_DA_ABERTURA.descidaDoNome),
                }}
              >
                {rastroDoV(vNoLockup)}
                <Animated.Image
                  testID="abertura-v-pulsando"
                  accessible
                  accessibilityLabel="Vupth, abrindo"
                  source={LOGO_V}
                  resizeMode="contain"
                  style={[vNoLockup, chegadaDoV]}
                />
              </View>
              <Animated.View style={{ opacity: entradaNome, transform: [{ translateY: entradaNome.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
                <View style={{ transform: [{ skewX: LAYOUT_DA_ABERTURA.inclinacaoDoNome }] }}>
                  <Text
                    testID="abertura-nome"
                    accessible={false}
                    style={{
                      marginLeft: LAYOUT_DA_ABERTURA.espacoNoLockupLargo,
                      fontFamily: LAYOUT_DA_ABERTURA.fonteDoNome,
                      fontSize: tamanhoDoNome,
                      letterSpacing: LAYOUT_DA_ABERTURA.espacoDaLetraDoNome,
                      color: cores.textPrimary,
                    }}
                  >
                    upth
                  </Text>
                </View>
              </Animated.View>
            </View>
          ) : (
            // LOCKUP VERTICAL: V em cima, "vupth" embaixo.
            <>
              <View style={{ position: "relative", width: v.width, height: v.height }}>
                {rastroDoV(v)}
                <Animated.Image
                  testID="abertura-v-pulsando"
                  accessible
                  accessibilityLabel="Vupth, abrindo"
                  source={LOGO_V}
                  resizeMode="contain"
                  style={[v, chegadaDoV]}
                />
              </View>
              <Animated.View
                testID="abertura-nome-inclinado"
                style={{
                  marginTop: LAYOUT_DA_ABERTURA.espacoEntreVupth,
                  opacity: entradaNome,
                  transform: [
                    { translateY: entradaNome.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
                    { skewX: LAYOUT_DA_ABERTURA.inclinacaoDoNome },
                  ],
                }}
              >
                <Text
                  testID="abertura-nome"
                  accessible={false}
                  style={{
                    fontFamily: LAYOUT_DA_ABERTURA.fonteDoNome,
                    fontSize: tamanhoDoNome,
                    letterSpacing: LAYOUT_DA_ABERTURA.espacoDaLetraDoNome,
                    color: cores.textPrimary,
                    // O vao a direita da ultima letra vem do letterSpacing negativo: sem
                    // a correcao o nome parece descentrado para a esquerda.
                    paddingLeft: LAYOUT_DA_ABERTURA.espacoDaLetraDoNome,
                  }}
                >
                  vupth
                </Text>
              </Animated.View>
            </>
          )}
        </View>
      </View>
      <View style={{ position: "absolute", bottom: 24, left: 24, right: 24, opacity: 0.35 }}>
        <CommitDoCodigo />
      </View>
    </Animated.View>
  );
}
