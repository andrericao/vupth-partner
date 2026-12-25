import { View, Text } from "react-native";
import { useAuthStore } from "@store/auth.store";
import { NOME_DO_PERFIL, temOsDoisPerfis, type Perfil } from "@lib/perfilAtual";

/**
 * troca-de-perfil (DEC-516): "Perfil: proprietário" ou "Perfil: profissional", no canto superior
 * direito. So informa; quem troca e o botao do rodape.
 */
export function PerfilAtual({ perfil }: { perfil: Perfil }) {
  const roles = useAuthStore((s) => s.user?.roles);
  if (!temOsDoisPerfis(roles)) return null;
  const dono = perfil === "dono";

  return (
    <View
      testID={`perfil-atual-${perfil}`}
      className={`self-end rounded-full px-3 py-1 mb-2 ${dono ? "bg-vupth-textPrimary" : "bg-vupth-green"}`}
    >
      <Text className={`font-display text-f11 ${dono ? "text-vupth-background" : "text-vupth-onGreen"}`}>
        Perfil: {NOME_DO_PERFIL[perfil]}
      </Text>
    </View>
  );
}
