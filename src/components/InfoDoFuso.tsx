import { Pressable } from "react-native";
import { Info } from "lucide-react-native";
import { useTema } from "@hooks/useTema";
import { avisar } from "@lib/confirmar";
import { mesmaHoraDaLoja, textoDosFusos } from "@lib/fusoDaLoja";

type Props = {
  /** O instante do horario ao lado; ausente = agora. */
  instante?: string | null;
  fuso: string | null | undefined;
};

/** i-do-fuso (DEC-524 e 527): diz o fuso da loja e o do celular; so aparece quando as horas divergem. */
export function InfoDoFuso({ instante, fuso }: Props) {
  const { cores } = useTema();
  const quando = instante ? new Date(instante) : new Date();
  if (mesmaHoraDaLoja(quando, fuso)) return null;
  return (
    <Pressable
      testID="info-do-fuso"
      accessibilityRole="button"
      accessibilityLabel="Ver o fuso horário"
      hitSlop={12}
      onPress={() => void avisar({ titulo: "Fuso horário", mensagem: textoDosFusos(quando, fuso) })}
    >
      <Info size={16} color={cores.textSecondary} />
    </Pressable>
  );
}
