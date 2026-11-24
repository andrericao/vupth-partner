import { Text } from "react-native";

import { partesDoTitulo } from "@lib/apresentacaoDoParceiro";
import { useTema } from "@hooks/useTema";

/** Corpo do titulo. A linha e mais justa que a do corpo: titulo grande pede entrelinha curta. */
export const TITULO_DA_APRESENTACAO = { tamanho: 34, linha: 38, espacoDaLetra: -1.2 } as const;

/**
 * O titulo do passo com UMA palavra no marca-texto.
 *
 * E o mesmo dispositivo da abertura (verde atras da palavra, forest por cima),
 * agora parado: a palavra marcada e o que a pessoa le se nao ler mais nada, e
 * cada passo tem a sua ("lugar", "ordem", "hora"). Uma so por tela — com duas
 * marcadas nada se destaca e o efeito vira decoracao.
 */
export function TituloMarcado({ titulo, destaque }: { titulo: string; destaque: string }) {
  const { cores } = useTema();
  const partes = partesDoTitulo(titulo, destaque);

  return (
    <Text
      testID="apresentacao-titulo"
      accessibilityRole="header"
      className="font-display text-vupth-textPrimary"
      style={{
        fontSize: TITULO_DA_APRESENTACAO.tamanho,
        lineHeight: TITULO_DA_APRESENTACAO.linha,
        letterSpacing: TITULO_DA_APRESENTACAO.espacoDaLetra,
      }}
    >
      {partes.antes}
      {partes.destaque ? (
        // O marca-texto usa o par fixo da marca: verde de fundo, forest por
        // cima — o unico par que nao muda entre claro e escuro.
        <Text
          // O par marca-texto e o fixo da marca (verde de fundo, forest por
          // cima) — o unico que nao muda entre claro e escuro. Vem do tema, e
          // nao de classe: `text-vupth-forest` e a cor do FUNDO no escuro.
          style={{
            backgroundColor: cores.green,
            color: cores.forest,
            // Sem a folga, a caixa verde cola no "l" e no "a" e le como
            // sublinhado grosso, nao como caneta passando por cima.
            paddingHorizontal: 4,
            lineHeight: 34,
          }}
        >
          {partes.destaque}
        </Text>
      ) : null}
      {partes.depois}
    </Text>
  );
}
