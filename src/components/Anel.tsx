import Svg, { Circle } from "react-native-svg";
import { useTema } from "@hooks/useTema";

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
