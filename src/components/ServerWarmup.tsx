import { Fragment, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View, Text, useWindowDimensions } from "react-native";
import { NwButton } from "@components/nw/Button";
import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { dicaDestaAbertura, type DicaDaAbertura } from "@lib/dicasDaAbertura";

// Tela do portao de readiness (ver src/lib/readiness.ts): o app espera a API
// responder antes de liberar login e cadastro. Sem citar servidor, API ou demora
// (abertura-profissional, PAR-10, DEC-40).
//
// Abertura do Partner (DEC-236): fundo `background` (#FFFFFF, o do splash nativo)
// e o V do icone. A composicao e CENTRADA, como bloco de marca: o V, o nome
// VUPTH embaixo dele e a dica por ultimo. O desenho pequeno que ficava com o V
// colado no topo e a frase a 50% da altura deixava um vazio grande embaixo e a
// frase quebrava alinhada a esquerda — o texto agora e centralizado por linha.
//
// MINIMO DE 4 s (DEC-232): mesmo com o portao aberto antes, a tela so comeca a sair
// passados 4 s. A dica RESPIRA em laco (escala e opacidade, ease in-out, os MESMOS
// numeros do Client — DEC-238); com "reduzir movimento" ligado, nada anima e a
// saida e imediata (apos os 4 s).
// Uma dica por abertura, sorteada pela rotacao guardada no aparelho; so as do
// mockup aprovado, sem dica de multa ou punicao (DEC-235).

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

/**
 * Tempo minimo da abertura: so o necessario para a chegada do V e o nome entrarem. Eram
 * 4 s fixos (DEC-232), que seguravam todo mundo — inclusive com o servidor quente — para
 * a frase ser lida. A frase deixou de ser o ponto da abertura; a cortina e.
 */
export const MINIMO_MS = 1300;
/**
 * A frase so entra se a espera passar disto. Em abertura rapida ela nem aparece: a pessoa
 * ve a marca e ja esta no app. Em cold start (Render hibernando), ela cobre a espera real.
 */
export const ESPERA_DA_DICA_MS = 1500;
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
/**
 * A CHEGADA do V (motion da abertura): ele entra da esquerda deixando um rastro de
 * 2 fantasmas, assenta e o rastro dissolve. O nome entra logo depois. E a propria
 * rapidez do nome virando movimento — o V nao "aparece", ele chega.
 */
export const CHEGADA = { distancia: 170, duracaoMs: 560, rastro: 3, espacoDoRastro: 26, nomeAtrasoMs: 340, nomeDuracaoMs: 380 };

/**
 * O LAYOUT da abertura, em um lugar so. O desenho e o mesmo nos dois apps (DEC-68,
 * referencia do Partner): bloco de marca centrado — V, nome VUPTH e a dica.
 */
export const LAYOUT_DA_ABERTURA = {
  /** Respiro lateral do bloco (a dica nao encosta na borda). */
  margemLateral: 28,
  /** Largura maxima do texto: em tela larga a frase nao vira uma linha so. */
  larguraMaximaDoTexto: 560,
  /** Distancia entre o bloco da marca (V + nome) e a dica. */
  espacoAposOMarca: 52,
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
  /** A dica: Archivo 800, os mesmos numeros do Client (DEC-238). */
  fonteDoTitulo: "Archivo_800ExtraBold",
  tamanhoDoTitulo: 25,
  alturaDaLinhaDoTitulo: 38,
  /** Em tela larga (web) a mesma frase cabe maior, sem mudar a proporcao. */
  tamanhoDoTituloLargo: 30,
  alturaDaLinhaDoTituloLargo: 44,
  /** A linha menor abaixo da dica, quando a dica tem `detalhe`. */
  tamanhoDoCorpo: 14,
  espacoTituloCorpo: 10,
};

type Props = {
  failed?: boolean;
  onRetry?: () => void;
  /** Portao aberto: passados os 4 s a tela sai e `onSaiu` avisa que ja pode ser trocada. */
  pronto?: boolean;
  /** Avisa que a abertura terminou e entrega o centro do V: e ali que a cortina nasce. */
  onSaiu?: (centro: { x: number; y: number }) => void;
};

export function ServerWarmup({ failed, onRetry, pronto = false, onSaiu }: Props) {
  const { width, height } = useWindowDimensions();
  const { cores } = useTema();
  const v = tamanhoDoV(width, height);
  const larga = width >= 768;
  // O PNG do V e uma forma so, com transparencia: aqui ele recebe a tinta do texto
  // (forest no claro), porque o V do arquivo do icone e um verde apagado que nao e
  // token da marca. Sem tint, o V saia #2E4C2F.
  const [respiro] = useState(() => new Animated.Value(0));
  const [chegada] = useState(() => new Animated.Value(0));
  const [entradaNome] = useState(() => new Animated.Value(0));
  const [entradaDica] = useState(() => new Animated.Value(0));
  const [marca] = useState(() => new Animated.Value(0));
  const [saindo, setSaindo] = useState(false);
  const vRef = useRef<View>(null);
  const [minimo, setMinimo] = useState(false);
  const [dica, setDica] = useState<DicaDaAbertura | null>(null);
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

  // A dica entra (fade + sobe) e respira em laco, a partir da montagem do laco: so
  // depois de saber se a pessoa pediu para reduzir o movimento. Reduzido: dica
  // parada e inteira.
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
      // A frase so entra se a espera passar de ESPERA_DA_DICA_MS: abertura rapida termina
      // antes disso e a pessoa nunca a ve. Com espera real, ela cobre o tempo.
      Animated.timing(entradaDica, { toValue: 1, duration: FADE_IN_MS, delay: ESPERA_DA_DICA_MS, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
      // O marca-texto se desenha uma vez por dica, depois do atraso; a largura nao roda no driver nativo.
      marca.setValue(0);
      Animated.timing(marca, { toValue: 1, duration: MARCA_TEXTO.duracaoMs, delay: ESPERA_DA_DICA_MS + MARCA_TEXTO.atrasoMs, easing: Easing.out(Easing.ease), useNativeDriver: false }).start();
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

  // Saida: passados os 4 s e com o portao aberto, entrega o centro do V para a cortina
  // nascer ali (ver src/components/CortinaDeMarca.tsx). A abertura nao faz mais fade: a
  // cortina cobre a tela e a navegacao acontece por baixo dela.
  const podeSair = pronto && minimo && !failed;
  useEffect(() => {
    if (!podeSair) return;
    // Se a medida nao responder (teste, view ainda nao montada), o centro cai no meio
    // da area da marca — o circulo nasce perto do V em vez de sumir.
    const semMedida = { x: width / 2, y: height * 0.4 };
    let entregue = false;
    const entregar = (centro: { x: number; y: number }) => {
      if (entregue) return;
      entregue = true;
      aoSair.current?.(centro);
    };
    movimentoReduzido().then((reduzido) => {
      if (!vivo.current) return;
      setSaindo(true);
      if (reduzido) {
        entregar(semMedida);
        return;
      }
      const no = vRef.current as unknown as {
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      } | null;
      if (!no?.measureInWindow) {
        entregar(semMedida);
        return;
      }
      no.measureInWindow((x, y, w, h) => entregar({ x: x + w / 2, y: y + h / 2 }));
      setTimeout(() => entregar(semMedida), 60);
    });
  }, [podeSair, width, height]);

  // O marca-texto cai na palavra escolhida da frase (`marcada`); sem ela, na ultima.
  // A pontuacao fica FORA da marca: em "Chegue na hora." o ponto nao entra na caixa.
  const semCauda = (p: string) => p.replace(/[.,!?;:…]+$/u, "");
  const cauda = (p: string) => p.slice(semCauda(p).length);
  const palavras = dica?.titulo.split(" ") ?? [];
  const achada = dica?.marcada ? palavras.findIndex((p) => semCauda(p) === dica.marcada) : -1;
  const indiceMarcada = achada >= 0 ? achada : palavras.length - 1;

  const tamanhoDoNome = larga ? LAYOUT_DA_ABERTURA.tamanhoDoNomeLargo : LAYOUT_DA_ABERTURA.tamanhoDoNome;
  // No lockup horizontal o V acompanha a altura de maiuscula da palavra.
  const vNoLockup = {
    width: Math.round(tamanhoDoNome * LAYOUT_DA_ABERTURA.alturaDoVNoLockup * (352 / 256)),
    height: Math.round(tamanhoDoNome * LAYOUT_DA_ABERTURA.alturaDoVNoLockup),
  };
  const tamanhoDaFonte = larga ? LAYOUT_DA_ABERTURA.tamanhoDoTituloLargo : LAYOUT_DA_ABERTURA.tamanhoDoTitulo;
  const alturaDaLinha = larga ? LAYOUT_DA_ABERTURA.alturaDaLinhaDoTituloLargo : LAYOUT_DA_ABERTURA.alturaDaLinhaDoTitulo;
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

  const textoDaDica = {
    fontFamily: LAYOUT_DA_ABERTURA.fonteDoTitulo,
    fontSize: tamanhoDaFonte,
    lineHeight: alturaDaLinha,
    letterSpacing: -0.2,
  } as const;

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
                ref={vRef}
                collapsable={false}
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
              <View ref={vRef} collapsable={false} style={{ position: "relative", width: v.width, height: v.height }}>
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

        {dica ? (
          <Animated.View
            testID="abertura-dica"
            style={{
              alignItems: "center",
              marginTop: LAYOUT_DA_ABERTURA.espacoAposOMarca,
              width: "100%",
              opacity: Animated.multiply(
                entradaDica,
                respiro.interpolate({ inputRange: [0, 1], outputRange: [1, RESPIRACAO.opacidadeMinima] }),
              ),
              transform: [{ scale: respiro.interpolate({ inputRange: [0, 1], outputRange: [1, RESPIRACAO.escalaMaxima] }) }],
            }}
          >
            {/* Palavra a palavra, em linha que quebra e e CENTRADA por linha: o marca-texto
                e um View (fundo green, folga vertical, sem overflow), nao um Text aninhado —
                a palavra sozinha na 2a linha, com acento, nao e cortada em cima. */}
            <View
              testID="abertura-dica-titulo"
              accessible
              accessibilityLabel={dica.titulo}
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                width: "100%",
                maxWidth: LAYOUT_DA_ABERTURA.larguraMaximaDoTexto,
              }}
            >
              {palavras.map((palavra, i) =>
                i === indiceMarcada ? (
                  <Fragment key={`${palavra}-${i}`}>
                    <View testID="abertura-dica-marca" style={{ borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 }}>
                      {/* A "caneta": o fundo green cresce de 0 a 100% da largura atras da palavra,
                          que fica legivel o tempo todo (onGreen sobre o branco e sobre o green). */}
                      <Animated.View
                        testID="abertura-dica-marca-fundo"
                        style={{
                          position: "absolute",
                          left: 0,
                          top: 0,
                          bottom: 0,
                          backgroundColor: cores.green,
                          borderRadius: 6,
                          width: marca.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                        }}
                      />
                      <Text style={[textoDaDica, { color: cores.onGreen }]}>{semCauda(palavra)}</Text>
                    </View>
                    {cauda(palavra) ? <Text style={[textoDaDica, { color: cores.textPrimary }]}>{cauda(palavra)}</Text> : null}
                    {/* O espaco depois da palavra marcada, fora do marca-texto (a frase segue). */}
                    {i < palavras.length - 1 ? <Text style={[textoDaDica, { color: cores.textPrimary }]}> </Text> : null}
                  </Fragment>
                ) : (
                  <Text key={`${palavra}-${i}`} style={[textoDaDica, { color: cores.textPrimary }]}>
                    {palavra}
                    {i < palavras.length - 1 ? " " : ""}
                  </Text>
                ),
              )}
            </View>
            {dica.detalhe ? (
              <Text
                testID="abertura-dica-detalhe"
                className="text-vupth-textSecondary"
                style={{ fontSize: LAYOUT_DA_ABERTURA.tamanhoDoCorpo, marginTop: LAYOUT_DA_ABERTURA.espacoTituloCorpo, textAlign: "center" }}
              >
                {dica.detalhe}
              </Text>
            ) : null}
          </Animated.View>
        ) : null}
      </View>
      <View style={{ position: "absolute", bottom: 24, left: 24, right: 24, opacity: 0.35 }}>
        <CommitDoCodigo />
      </View>
    </Animated.View>
  );
}
