import { View, Text, Pressable, Linking } from "react-native";

// termos-no-rodape (PAR-4, Andre 15/10): "falta o link de Termos de uso e
// Politica de privacidade no rodape (tela de entrada e Perfil/Menu), igual ao
// Client". As paginas legais ja estao no ar no web do Client (/termos e
// /privacidade, paginas-legais) e valem para os dois apps.
// termos-vem-do-suporte (PAR-14, Andre 14/11): os termos moram no site do Suporte,
// fonte unica para todos os apps e ambientes. O app so aponta para la.
export const SITE_DO_SUPORTE = "https://suporte.vupth.com";

export function linkLegal(pagina: "termos" | "privacidade"): string {
  return `${SITE_DO_SUPORTE}/${pagina}`;
}

async function abrir(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    // sem navegador: nada a fazer na tela
  }
}

export function LinksLegais({ className = "" }: { className?: string }) {
  return (
    <View className={`flex-row justify-center items-center gap-2 ${className}`} testID="links-legais">
      <Pressable onPress={() => abrir(linkLegal("termos"))} hitSlop={8} accessibilityRole="link" testID="link-termos">
        <Text className="font-body text-xs text-vupth-textSecondary underline">Termos de uso</Text>
      </Pressable>
      <Text className="font-body text-xs text-vupth-textSecondary">·</Text>
      <Pressable
        onPress={() => abrir(linkLegal("privacidade"))}
        hitSlop={8}
        accessibilityRole="link"
        testID="link-privacidade"
      >
        <Text className="font-body text-xs text-vupth-textSecondary underline">Política de privacidade</Text>
      </Pressable>
    </View>
  );
}
