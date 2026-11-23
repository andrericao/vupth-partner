import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { useCortinaStore } from "@store/cortina.store";

// A CORTINA (ver src/store/cortina.store.ts): um circulo da marca nasce no centro do V,
// cobre a tela, a navegacao acontece por baixo e o circulo encolhe de volta para o mesmo
// ponto, revelando a tela de verdade. E o movimento da referencia do Laboratorio Estudio
// Mangue: o circulo nasce e morre no ponto tocado, e e isso que amarra as duas telas.
//
// Sem `clip-path` (que o React Native nao tem nos dois lados): o circulo e um View
// redondo do tamanho necessario para cobrir a tela, escalado de 0 a 1. A escala parte do
// centro do proprio View, que fica no centro do V — entao ele cresce e some no lugar certo.
//
// Com "reduzir movimento" ligado, a troca e seca: navega e some, sem animacao.
const COBRIR = { duracaoMs: 360, atrasoMs: 40 };
const REVELAR = { duracaoMs: 420 };

export function CortinaDeMarca() {
  const { width, height } = useWindowDimensions();
  const { cores } = useTema();
  const alvo = useCortinaStore((s) => s.alvo);
  const encerrar = useCortinaStore((s) => s.encerrar);
  const [escala] = useState(() => new Animated.Value(0));
  const vivo = useRef(true);

  // O circulo precisa alcancar o canto mais distante do centro do V.
  const raio = useMemo(() => {
    if (!alvo) return 0;
    const cantos = [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ];
    return Math.max(...cantos.map(([x, y]) => Math.hypot(x - alvo.x, y - alvo.y)));
  }, [alvo, width, height]);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    if (!alvo) return;
    let cancelado = false;
    escala.setValue(0);
    movimentoReduzido().then((reduzido) => {
      if (cancelado || !vivo.current) return;
      if (reduzido) {
        router.replace(alvo.rota as never);
        encerrar();
        return;
      }
      Animated.timing(escala, {
        toValue: 1,
        duration: COBRIR.duracaoMs,
        delay: COBRIR.atrasoMs,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished || cancelado || !vivo.current) return;
        // A tela de destino entra com a tela coberta: o corte fica escondido.
        router.replace(alvo.rota as never);
        // Um frame para a rota montar; so entao o circulo se abre.
        requestAnimationFrame(() => {
          if (cancelado || !vivo.current) return;
          Animated.timing(escala, {
            toValue: 0,
            duration: REVELAR.duracaoMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished: abriu }) => {
            if (abriu && !cancelado && vivo.current) encerrar();
          });
        });
      });
    });
    return () => {
      cancelado = true;
    };
  }, [alvo, encerrar, escala]);

  if (!alvo) return null;

  return (
    <View testID="cortina" pointerEvents="auto" style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]}>
      <Animated.View
        testID="cortina-circulo"
        style={{
          position: "absolute",
          width: raio * 2,
          height: raio * 2,
          borderRadius: raio,
          left: alvo.x - raio,
          top: alvo.y - raio,
          backgroundColor: cores.green,
          transform: [{ scale: escala }],
        }}
      />
    </View>
  );
}
