import Svg, { Circle } from "react-native-svg";
import { useTema } from "@hooks/useTema";

// O disco e o tracejado sao desenhos, e nao fundo e borda: no Android, a peca que ganha fundo ou borda
// depois de montada perde o redondo e sai quadrada (prints da etapa 25, 27/12).

/** Disco verde da etapa feita; fica por trás do ✓. */
export function Disco({ tamanho }: { tamanho: number }) {
  const { cores } = useTema();
  return (
    <Svg testID="anel-disco" width={tamanho} height={tamanho} style={{ position: "absolute" }}>
      <Circle cx={tamanho / 2} cy={tamanho / 2} r={tamanho / 2} fill={cores.green} />
    </Svg>
  );
}

/** Círculo tracejado da próxima etapa. */
export function AnelTracejado({ tamanho, traco }: { tamanho: number; traco: number }) {
  const { cores } = useTema();
  const raio = (tamanho - traco) / 2;
  const passo = (2 * Math.PI * raio) / 14;
  return (
    <Svg testID="anel-tracejado" width={tamanho} height={tamanho} style={{ position: "absolute" }}>
      <Circle cx={tamanho / 2} cy={tamanho / 2} r={raio} strokeWidth={traco} fill="none" stroke={cores.textPrimary} strokeDasharray={[passo * 0.6, passo * 0.4]} />
    </Svg>
  );
}

/** Anel que enche no sentido do relógio; fica por trás de quem o contém. */
export function Anel({ tamanho, traco, parte }: { tamanho: number; traco: number; /** De 0 a 1. */ parte: number }) {
  const { cores } = useTema();
  const raio = (tamanho - traco) / 2;
  const volta = 2 * Math.PI * raio;
  const aro = { cx: tamanho / 2, cy: tamanho / 2, r: raio, strokeWidth: traco, fill: "none" };
  return (
    <Svg width={tamanho} height={tamanho} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
      <Circle {...aro} stroke={cores.border} />
      <Circle {...aro} stroke={cores.green} strokeDasharray={[volta * parte, volta]} />
    </Svg>
  );
}
