import { useEffect } from "react";
import { Text, View } from "react-native";

const DURACAO = 3200;

/** Aviso curto no alto da tela: some sozinho e não recebe toque. Aviso novo (outro `id`) recomeça o tempo. */
export function AvisoPassageiro({
  aviso,
  aoSumir,
}: {
  aviso: { id: number; texto: string } | null;
  aoSumir: () => void;
}) {
  const id = aviso?.id;
  useEffect(() => {
    if (id == null) return;
    const t = setTimeout(aoSumir, DURACAO);
    return () => clearTimeout(t);
  }, [id, aoSumir]);

  if (!aviso) return null;
  return (
    <View
      testID="aviso-passageiro"
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      className="absolute left-4 right-4 top-4 bg-vupth-textPrimary rounded-card px-4 py-3"
    >
      <Text className="font-body text-f13 text-vupth-background">{aviso.texto}</Text>
    </View>
  );
}
