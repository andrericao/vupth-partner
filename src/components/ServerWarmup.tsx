import { useEffect, useRef, useState } from "react";
import { Animated, Easing, View, Text, useWindowDimensions } from "react-native";
import { NwButton } from "@components/nw/Button";
import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { EASE, MS, movimentoReduzido } from "@lib/motion";
import { vars } from "nativewind";
import { coresDoTema, varsDoTema } from "@theme/tema";
import { dicaDestaAbertura, type DicaDaAbertura } from "@lib/dicasDaAbertura";

// Tela do portao de readiness (ver src/lib/readiness.ts): o app espera a API
// responder antes de liberar login e cadastro.
//
// abertura-profissional (PAR-10, DEC-40, Andre 15/10): "nao existe PREPARANDO
// SERVIDOR na producao [...] temos que ser profissional, nao passar a imagem de
// amador". A tela e a da marca: o V e um indicador discreto, sem citar
// servidor, API ou tempo de espera. O portao continua por baixo (no staging o
// cold start do Render segue existindo).
//
// abertura-v-pulsando (PAR-2, Andre 15/10): sem spinner — o V sem fundo
// pulsa de leve e devagar, so para dar a sensacao de carregando. O Client
// copia esta abertura (DEC-68).
//
// abertura-sem-piscar (18/10): o pulso escurecia o V ate 55% de opacidade a cada
// ciclo, e na tela de saida o V sumia de uma vez. Agora o V ENTRA por varredura
// (o splash do Partner nao tem V, entao ele nunca aparece pela metade de outro
// jeito), pulsa so de 1 a 0,92 e SAI inteiro para a esquerda quando o portao
// abre. Nao ha mais minimo de splash: o unico tempo fixo e a varredura.
//
// Tema (DEC-75): a abertura SEGUE o tema. O fundo e o `background` e, no escuro,
// o V passa a green (design.html#tokens-escuros: "o V e o icone em verde, so no
// escuro", 12,25:1 sobre o background). O layout raiz so mostra esta tela depois
// de ler o tema do aparelho, entao quem escolheu o escuro nao ve um clarao
// branco. No claro nada muda: o V segue o PNG como esta.
//
// abertura-verde (DEC-233, Andre 21/11): o splash nativo do Partner e forest
// (#163300), entao a abertura e SEMPRE a do tema escuro dos tokens, qualquer que
// seja o tema do app: fundo `surface` (= forest no escuro), V e texto claros
// (`background` do claro = branco puro no V e no titulo, `greenTint` do claro no corpo) e o marca-texto BRANCO (`background` do claro) com a palavra em `forest`;
// a barra de 4 s tambem e branca. As classes `vupth-*` leem as variaveis do escuro por `vars()`.
//
// abertura-dicas (DEC-230/231/232, Andre 21/11): a opcao 3 do mockup (marca-texto),
// respiracao B. Minimo de 4 s MESMO com tudo carregado (substitui o "sem minimo" de
// 18/10); o V fica parado no alto (a varredura de entrada e a saida seguem); a dica
// ocupa o meio e respira: escala 1 a 1,025 e opacidade 0,9 a 1, em laco de 3,6 s,
// ease in-out. Movimento reduzido: dica parada e saida imediata (apos os 4 s).

const LOGO_V = require("../../assets/logo-v.png");
const V = { width: 96, height: 80 };
const VARREDURA_MS = 600;
/** Tempo minimo da abertura (DEC-232): vale mesmo com o servidor quente. */
export const MINIMO_MS = 4000;
/** Respiracao B: ciclo de 3,6 s (meia volta de 1,8 s), escala ate 1,025, opacidade ate 90%. */
export const RESPIRACAO = { meiaVoltaMs: 1800, escala: 1.025, opacidadeMin: 0.9 };

type Props = {
  failed?: boolean;
  onRetry?: () => void;
  /** Portao aberto: o V sai e `onSaiu` avisa quando a tela ja pode ser trocada. */
  pronto?: boolean;
  onSaiu?: () => void;
};

export function ServerWarmup({ failed, onRetry, pronto = false, onSaiu }: Props) {
  const { width } = useWindowDimensions();
  const [cores] = useState(() => coresDoTema("escuro"));
  // Branco puro: o token `background` do CLARO (#FFFFFF), que o escuro nao tem.
  const [branco] = useState(() => coresDoTema("claro").background);
  // Corpo da dica: so cor de identidade do tema CLARO (o escuro esta oculto); o
  // `greenTint` tem ~12:1 sobre o forest. O textSecondary do escuro (#B5C2AB) nao entra.
  const [corpo] = useState(() => coresDoTema("claro").greenTint);
  const [variaveis] = useState(() => vars(varsDoTema("escuro")));
  // O PNG do V e uma forma so, com transparencia: `tintColor` o repinta inteiro.
  // Forest sobre forest seria 1:1, entao o V e branco (André, 21/11).
  const tinta = { tintColor: branco };
  const [varredura] = useState(() => new Animated.Value(0));
  const [deslize] = useState(() => new Animated.Value(0));
  const [respiro] = useState(() => new Animated.Value(0));
  const [entradaDica] = useState(() => new Animated.Value(0));
  const [barra] = useState(() => new Animated.Value(0));
  const [saida] = useState(() => new Animated.Value(0));
  const [entrou, setEntrou] = useState(false);
  const vivo = useRef(true);
  const aoSair = useRef(onSaiu);
  // Uma dica por abertura, no meio da tela (rotacao guardada no aparelho).
  const [dica, setDica] = useState<DicaDaAbertura | null>(null);
  useEffect(() => {
    let vivoDica = true;
    dicaDestaAbertura().then((d) => {
      if (vivoDica) setDica(d);
    });
    return () => {
      vivoDica = false;
    };
  }, []);

  // Tempo minimo: a saida so comeca depois dele, mesmo com o portao aberto antes.
  const [minimo, setMinimo] = useState(false);
  useEffect(() => {
    if (failed) return;
    const t = setTimeout(() => setMinimo(true), MINIMO_MS);
    // A barra branca enche em 4 s (o minimo); movimento reduzido a mostra cheia.
    barra.setValue(0);
    let enchendo: Animated.CompositeAnimation | null = null;
    let vivoBarra = true;
    movimentoReduzido().then((reduzido) => {
      if (!vivoBarra) return;
      if (reduzido) {
        barra.setValue(1);
        return;
      }
      enchendo = Animated.timing(barra, { toValue: 1, duration: MINIMO_MS, easing: Easing.linear, useNativeDriver: false });
      enchendo.start();
    });
    return () => {
      vivoBarra = false;
      enchendo?.stop();
      clearTimeout(t);
      setMinimo(false);
    };
  }, [failed, barra]);

  // A dica entra (fade) e respira em laco; movimento reduzido a deixa parada.
  useEffect(() => {
    if (failed || !dica) return;
    let vivoDica = true;
    let laco2: Animated.CompositeAnimation | null = null;
    movimentoReduzido().then((reduzido) => {
      if (!vivoDica) return;
      if (reduzido) {
        entradaDica.setValue(1);
        return;
      }
      Animated.timing(entradaDica, { toValue: 1, duration: MS.entrada, easing: EASE.entrada, useNativeDriver: true }).start();
      const meia = { duration: RESPIRACAO.meiaVoltaMs, easing: Easing.inOut(Easing.ease), useNativeDriver: true };
      laco2 = Animated.loop(
        Animated.sequence([Animated.timing(respiro, { ...meia, toValue: 1 }), Animated.timing(respiro, { ...meia, toValue: 0 })])
      );
      laco2.start();
    });
    return () => {
      vivoDica = false;
      laco2?.stop();
    };
  }, [failed, dica, respiro, entradaDica]);

  // O callback e lido na hora de sair, nao na de montar.
  useEffect(() => {
    aoSair.current = onSaiu;
  }, [onSaiu]);

  // Entrada por varredura, e depois o pulso. Falhou: o V fica parado e inteiro.
  useEffect(() => {
    vivo.current = true;
    if (failed) return;
    varredura.setValue(0);
    deslize.setValue(0);
    let entrada: Animated.CompositeAnimation | null = null;
    movimentoReduzido().then((reduzido) => {
      if (!vivo.current) return;
      if (reduzido) {
        varredura.setValue(1);
        deslize.setValue(1);
        setEntrou(true);
        return;
      }
      entrada = Animated.parallel([
        // A largura nao roda no driver nativo; e so uma View de 96 px.
        Animated.timing(varredura, { toValue: 1, duration: VARREDURA_MS, easing: EASE.varredura, useNativeDriver: false }),
        Animated.timing(deslize, { toValue: 1, duration: VARREDURA_MS, easing: EASE.varredura, useNativeDriver: true }),
      ]);
      entrada.start(({ finished }) => {
        if (!finished || !vivo.current) return;
        setEntrou(true);
      });
    });
    return () => {
      vivo.current = false;
      entrada?.stop();
      // Falhou e tentou de novo: o V entra outra vez, e a saida precisa esperar
      // esta nova varredura, nao a da tentativa anterior.
      setEntrou(false);
    };
  }, [failed, varredura, deslize]);

  // O portao pode abrir antes de a varredura acabar (staging quente): a saida
  // espera o V estar inteiro, senao ele sairia cortado pela metade.
  useEffect(() => {
    if (!pronto || !entrou || !minimo || failed) return;
    movimentoReduzido().then((reduzido) => {
      if (!vivo.current) return;
      if (reduzido) {
        aoSair.current?.();
        return;
      }
      Animated.timing(saida, { toValue: 1, duration: MS.saida, easing: EASE.saida, useNativeDriver: true }).start(
        ({ finished }) => {
          if (finished && vivo.current) aoSair.current?.();
        }
      );
    });
  }, [pronto, entrou, minimo, failed, saida]);

  // O marca-texto cai na ultima palavra do titulo.
  const palavras = dica?.titulo.split(" ") ?? [];
  const titulo = { resto: palavras.slice(0, -1), marcada: palavras.slice(-1)[0] ?? "" };

  return (
    <View className="flex-1 items-center justify-center bg-vupth-surface px-6" style={variaveis}>
      <View className="items-center gap-6 w-full" style={failed ? undefined : { flex: 1, justifyContent: "flex-start", paddingTop: "20%" }}>
        {failed ? (
          <Animated.Image
            source={LOGO_V}
            resizeMode="contain"
            accessibilityLabel="Vupth"
            testID="abertura-v"
            style={[V, tinta]}
          />
        ) : (
          <Animated.View
            style={{
              transform: [{ translateX: saida.interpolate({ inputRange: [0, 1], outputRange: [0, -(width / 2 + V.width)] }) }],
              opacity: saida.interpolate({ inputRange: [0, 0.8], outputRange: [1, 0], extrapolate: "clamp" }),
            }}
          >
            <Animated.View
              accessible
              accessibilityLabel="Vupth, abrindo"
              testID="abertura-v-pulsando"
              style={V}
            >
              <Animated.View
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  height: V.height,
                  overflow: "hidden",
                  width: varredura.interpolate({ inputRange: [0, 1], outputRange: [0, V.width] }),
                }}
              >
                <Animated.Image
                  source={LOGO_V}
                  resizeMode="contain"
                  style={[V, tinta, { transform: [{ translateX: deslize.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }]}
                />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        )}
        {!failed && dica && (
          <View style={{ flex: 1, justifyContent: "center", alignSelf: "stretch" }}>
            <Animated.View
              testID="abertura-dica"
              style={{
                opacity: Animated.multiply(
                  entradaDica,
                  respiro.interpolate({ inputRange: [0, 1], outputRange: [RESPIRACAO.opacidadeMin, 1] }),
                ),
                transform: [{ scale: respiro.interpolate({ inputRange: [0, 1], outputRange: [1, RESPIRACAO.escala] }) }],
              }}
            >
              {/* Palavra a palavra, em linha que quebra: o marca-texto e um View (fundo
                  branco, padding vertical, sem overflow), nao um Text aninhado — assim a
                  palavra sozinha na 2a linha, com acento, nao e cortada em cima. */}
              <View
                testID="abertura-dica-titulo"
                accessible
                accessibilityLabel={dica.titulo}
                style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}
              >
                {titulo.resto.map((palavra, i) => (
                  <Text key={`${palavra}-${i}`} className="font-heading text-[25px] leading-[31px]" style={{ color: branco }}>
                    {palavra}
                    {" "}
                  </Text>
                ))}
                <View testID="abertura-dica-marca" style={{ backgroundColor: branco, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 3 }}>
                  <Text className="font-heading text-[25px] leading-[31px]" style={{ color: cores.forest }}>
                    {titulo.marcada}
                  </Text>
                </View>
              </View>
              <Text testID="abertura-dica-detalhe" className="font-body text-sm mt-2.5" style={{ color: corpo }}>
                {dica.detalhe}
              </Text>
            </Animated.View>
          </View>
        )}
        {!failed && (
          <View testID="abertura-barra" style={{ alignSelf: "stretch", height: 2, backgroundColor: cores.forestSoft, overflow: "hidden" }}>
            <Animated.View
              testID="abertura-barra-cheia"
              style={{ height: 2, backgroundColor: branco, width: barra.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }}
            />
          </View>
        )}
        {failed && (
          <>
            <View className="items-center gap-2">
              <Text className="font-heading text-lg text-vupth-textPrimary text-center">
                Não foi possível abrir o app
              </Text>
              <Text className="font-body text-sm text-vupth-textSecondary text-center">
                Confira a sua internet e tente de novo.
              </Text>
            </View>
            {onRetry && (
              <NwButton title="Tentar de novo" onPress={onRetry} className="self-stretch mt-2" />
            )}
          </>
        )}
        {/* O commit ja na abertura: e a primeira tela que o Andre ve sem login
            (commit-visivel, 03/10). */}
        <CommitDoCodigo />
      </View>
    </View>
  );
}
