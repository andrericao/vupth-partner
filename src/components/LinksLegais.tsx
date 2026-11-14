import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { ModalDosTermos, type Aba } from "@components/TermosEPrivacidade";

// termos-no-rodape (PAR-4, Andre 15/10): "Termos de uso" e "Politica de privacidade" no rodape
// (entrada, login, cadastro, Ajustes e Menu do dono). termos-sempre-no-rodape (PAR-13): ultimo
// elemento da tela, centralizado, texto pequeno, textSecondary.
// termos-telas-no-app (PAR-2, DEC-207, Andre 14/11): os links abrem a tela propria do app, com as
// abas, por cima da tela atual, sem sair para o navegador (desfaz o link para o site do PAR-14).
// O texto e o da parte do profissional e dono de suporte.vupth.com.

export function LinksLegais({ className = "" }: { className?: string }) {
  const [aberta, setAberta] = useState<Aba | null>(null);
  return (
    <>
      <View className={`flex-row justify-center items-center gap-2 ${className}`} testID="links-legais">
        <Pressable onPress={() => setAberta("uso")} hitSlop={8} accessibilityRole="link" testID="link-termos">
          <Text className="font-body text-xs text-vupth-textSecondary underline">Termos de uso</Text>
        </Pressable>
        <Text className="font-body text-xs text-vupth-textSecondary">·</Text>
        <Pressable
          onPress={() => setAberta("privacidade")}
          hitSlop={8}
          accessibilityRole="link"
          testID="link-privacidade"
        >
          <Text className="font-body text-xs text-vupth-textSecondary underline">Política de privacidade</Text>
        </Pressable>
      </View>
      <ModalDosTermos aba={aberta} onFechar={() => setAberta(null)} />
    </>
  );
}

/**
 * O botao "Termos e Privacidade" da entrada (PAR-2, DEC-207: "um botão de acesso fácil"), logo abaixo
 * do "Entrar", alem da linha do rodape. Abre a tela com as abas, nos Termos de Uso.
 */
export function BotaoTermos() {
  const [aba, setAba] = useState<Aba | null>(null);
  return (
    <>
      <Pressable
        onPress={() => setAba("uso")}
        hitSlop={8}
        accessibilityRole="button"
        testID="botao-termos"
        className="self-center py-1 active:opacity-70"
      >
        <Text className="font-heading text-sm text-vupth-textPrimary">Termos e Privacidade</Text>
      </Pressable>
      <ModalDosTermos aba={aba} onFechar={() => setAba(null)} />
    </>
  );
}
