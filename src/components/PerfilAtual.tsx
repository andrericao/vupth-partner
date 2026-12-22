import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import { ArrowLeftRight } from "lucide-react-native";
import { useAuthStore } from "@store/auth.store";
import { useTema } from "@hooks/useTema";
import { TROCA, temOsDoisPerfis, type Perfil } from "@lib/perfilAtual";

type Props = {
  perfil: Perfil;
  /** false = so diz o perfil (telas onde trocar largaria o que se esta fazendo). */
  trocar?: boolean;
};

/** troca-de-perfil (DEC-437): "Você está como ..." e o caminho para o outro perfil. */
export function PerfilAtual({ perfil, trocar = true }: Props) {
  const { cores } = useTema();
  const roles = useAuthStore((s) => s.user?.roles);
  if (!temOsDoisPerfis(roles)) return null;
  const { rotulo, acessivel, rota } = TROCA[perfil];

  return (
    <View
      testID={`perfil-atual-${perfil}`}
      className="flex-row items-center justify-between gap-3 bg-vupth-greenTint rounded-card px-4 min-h-[44px] mb-4"
    >
      <Text className="flex-1 font-body text-f13 text-vupth-onGreenTint py-2">Você está como {perfil}</Text>
      {trocar && (
        <Pressable
          testID="trocar-de-perfil"
          accessibilityRole="button"
          accessibilityLabel={acessivel}
          // replace: o voltar do Android nao devolve ao outro perfil sem a pessoa ver (como no Menu).
          onPress={() => router.replace(rota as any)}
          className="flex-row items-center gap-2 min-h-[44px] active:opacity-70"
        >
          <ArrowLeftRight size={16} color={cores.onGreenTint} />
          <Text className="font-body text-f13 font-semibold text-vupth-onGreenTint">{rotulo}</Text>
        </Pressable>
      )}
    </View>
  );
}
