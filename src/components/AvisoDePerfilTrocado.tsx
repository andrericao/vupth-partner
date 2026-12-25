import { useEffect } from "react";
import { View, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTrocaDePerfilStore } from "@store/trocaDePerfil.store";
import { NOME_DO_PERFIL, type Perfil } from "@lib/perfilAtual";

const DURACAO = 2200;
/** A altura da barra de abas, sem a area segura (a mesma dos dois layouts). */
const BARRA = 72;

/** Aviso curto depois da troca (DEC-516): confirma o perfil, some sozinho e nao recebe toque. */
export function AvisoDePerfilTrocado({ perfil }: { perfil: Perfil }) {
  const insets = useSafeAreaInsets();
  const recem = useTrocaDePerfilStore((s) => s.recemTrocado);
  const apagar = useTrocaDePerfilStore((s) => s.apagar);
  const visivel = recem === perfil;

  useEffect(() => {
    if (!visivel) return;
    const t = setTimeout(apagar, DURACAO);
    return () => clearTimeout(t);
  }, [visivel, apagar]);

  if (!visivel) return null;
  return (
    <View
      testID="aviso-perfil-trocado"
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      className="absolute left-4 right-4 bg-vupth-textPrimary rounded-card px-4 py-3"
      style={{ bottom: BARRA + insets.bottom + 12 }}
    >
      <Text className="font-body text-f13 text-vupth-background text-center">
        Agora você está como {NOME_DO_PERFIL[perfil]}.
      </Text>
    </View>
  );
}
