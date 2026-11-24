import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { useCortinaStore } from "@store/cortina.store";

// A CORTINA DA MARCA (ver src/store/cortina.store.ts): uma folha da cor da marca sobe de
// baixo, cobre a abertura e CONTINUA subindo ate sair — como uma cortina que passa na
// frente da tela. A navegacao acontece com a tela coberta, e a folha revela o app de
// baixo para cima.
//
// A cortina mora no layout raiz, ACIMA do Slot, para sobreviver a troca de rota enquanto
// cobre. Quem pede para cobrir e a abertura, que entrega a rota.
//
// Com "reduzir movimento" ligado, a troca e seca: navega e some, sem animacao.
const COBRIR = { duracaoMs: 380, atrasoMs: 30 };
const REVELAR = { duracaoMs: 420 };

export function CortinaDeMarca() {
  const { height } = useWindowDimensions();
  const { cores } = useTema();
  const alvo = useCortinaStore((s) => s.alvo);
  const encerrar = useCortinaStore((s) => s.encerrar);
  // 0 = folha abaixo da tela, 1 = cobrindo, 2 = folha acima da tela (saiu).
  const [sobe] = useState(() => new Animated.Value(0));
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    if (!alvo) return;
    let cancelado = false;
    sobe.setValue(0);
    movimentoReduzido().then((reduzido) => {
      if (cancelado || !vivo.current) return;
      if (reduzido) {
        router.replace(alvo.rota as never);
        encerrar();
        return;
      }
      // Sobe ate cobrir.
      Animated.timing(sobe, {
        toValue: 1,
        duration: COBRIR.duracaoMs,
        delay: COBRIR.atrasoMs,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished || cancelado || !vivo.current) return;
        // A tela de destino entra com a tela coberta: o corte fica escondido.
        router.replace(alvo.rota as never);
        requestAnimationFrame(() => {
          if (cancelado || !vivo.current) return;
          // Continua subindo e sai, revelando o app de baixo para cima.
          Animated.timing(sobe, {
            toValue: 2,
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
  }, [alvo, encerrar, sobe]);

  if (!alvo) return null;

  return (
    <View testID="cortina" pointerEvents="auto" style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000, overflow: "hidden" }]}>
      <Animated.View
        testID="cortina-folha"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          // Um pouco mais alta que a tela: cobre as bordas do aparelho com barra de gestos.
          height: height + 2,
          backgroundColor: cores.green,
          transform: [{ translateY: sobe.interpolate({ inputRange: [0, 1, 2], outputRange: [height + 2, 0, -(height + 2)] }) }],
        }}
      />
    </View>
  );
}
