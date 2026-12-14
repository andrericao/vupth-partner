import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { movimentoReduzido } from "@lib/motion";
import { useTema } from "@hooks/useTema";
import { useCortinaStore } from "@store/cortina.store";
import { useAuthStore } from "@store/auth.store";
import { liberarDestino } from "@lib/destinoDoAviso";

// A CORTINA DA MARCA (ver src/store/cortina.store.ts): um circulo da cor da marca nasce
// no CANTO SUPERIOR DIREITO, cresce varrendo a tela na diagonal ate cobrir, a navegacao
// acontece por baixo e ele fecha de volta no mesmo canto, revelando o app.
//
// E o gesto da referencia do Laboratorio Estudio Mangue: o circulo nasce e morre no canto
// do botao que foi tocado (la, o "Entrar" no alto a direita). A ancora ser a mesma nos dois
// sentidos e o que amarra a abertura a tela seguinte.
//
// A cortina mora no layout raiz, ACIMA do Slot, para sobreviver a troca de rota enquanto
// cobre. Sem `clip-path`: o circulo e um View redondo com raio = diagonal (cobre a tela a
// partir do canto), escalado de 0 a 1.
//
// Com "reduzir movimento" ligado, a troca e seca: navega e some, sem animacao.
const COBRIR = { duracaoMs: 400, atrasoMs: 30 };
const REVELAR = { duracaoMs: 440 };

export function CortinaDeMarca() {
  const { width, height } = useWindowDimensions();
  const { cores } = useTema();
  const alvo = useCortinaStore((s) => s.alvo);
  const encerrar = useCortinaStore((s) => s.encerrar);
  const [escala] = useState(() => new Animated.Value(0));
  const vivo = useRef(true);

  // Raio para cobrir a tela a partir do canto: a diagonal.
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
      if (reduzido) {
        router.replace(alvo.rota as never);
        liberarDestino(useAuthStore.getState().isAuthenticated);
        encerrar();
        return;
      }
      // Cresce do canto superior direito, varrendo a tela para o inferior esquerdo.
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
        // DEC-339: o toque no aviso que abriu o app entra agora, por cima da entrada.
        liberarDestino(useAuthStore.getState().isAuthenticated);
        requestAnimationFrame(() => {
          if (cancelado || !vivo.current) return;
          // Fecha de volta no mesmo canto, revelando o app na diagonal.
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
          // Centro no canto superior direito: left = width - raio, top = -raio.
          left: width - raio,
          top: -raio,
          backgroundColor: cores.green,
          transform: [{ scale: escala }],
        }}
      />
    </View>
  );
}
