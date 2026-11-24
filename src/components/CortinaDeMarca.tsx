import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { useCortinaStore } from "@store/cortina.store";

// A CORTINA DA MARCA (ver src/store/cortina.store.ts): um circulo da cor da marca nasce
// no meio da abertura (perto do V), cobre a tela, a navegacao acontece por baixo e ele
// ENCOLHE PARA O CANTO SUPERIOR DIREITO, revelando o app na diagonal — como na referencia
// do Laboratorio Estudio Mangue, em que o circulo morre no canto do botao que foi tocado.
//
// A cortina mora no layout raiz, ACIMA do Slot, para sobreviver a troca de rota enquanto
// cobre. Quem pede para cobrir e a abertura, que entrega a rota.
//
// Sem `clip-path`: o circulo e um View redondo grande o bastante para cobrir a tela a
// partir de qualquer ponto, escalado de 0 a 1. Ao cobrir, a posicao troca para o canto
// (invisivel, a tela ja esta coberta) e a escala volta a 0 dali.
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
  // De onde o circulo encolhe: o meio da abertura ao cobrir, o canto ao revelar.
  const [ancora, setAncora] = useState({ x: width / 2, y: height * 0.4 });
  const vivo = useRef(true);

  // Raio para cobrir a tela a partir de qualquer ancora: a diagonal.
  const raio = Math.hypot(width, height);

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
      // O circulo nasce no meio da abertura (perto do V) e so encolhe para o canto ao revelar.
      setAncora({ x: width / 2, y: height * 0.4 });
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
        // Troca a ancora para o canto com a tela coberta: o circulo passa a encolher dali.
        setAncora({ x: width, y: 0 });
        requestAnimationFrame(() => {
          if (cancelado || !vivo.current) return;
          Animated.timing(escala, {
            toValue: 0,
            duration: REVELAR.duracaoMs,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished: saiu }) => {
            if (saiu && !cancelado && vivo.current) encerrar();
          });
        });
      });
    });
    return () => {
      cancelado = true;
    };
  }, [alvo, encerrar, escala, width, height]);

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
          left: ancora.x - raio,
          top: ancora.y - raio,
          backgroundColor: cores.green,
          transform: [{ scale: escala }],
        }}
      />
    </View>
  );
}
