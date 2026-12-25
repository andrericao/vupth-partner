import { useState } from "react";
import { View, ScrollView } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { SaldoDoProfissional, type AbaDoSaldo } from "@components/SaldoDoProfissional";

// saldo-em-duas-abas (DEC-399): a tela do saldo, dentro de Relatorios (o mockup marca essa aba).
export default function SaldoScreen() {
  const [aba, setAba] = useState<AbaDoSaldo>("saldo");
  return (
    <ScrollView className="flex-1 bg-vupth-background" contentContainerStyle={{ flexGrow: 1 }}>
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title={aba === "saldo" ? "Receita do período" : "Balanço"} onBack={() => router.navigate("/(professional)/my-day" as any)} />
        <SaldoDoProfissional onAba={setAba} />
      </View>
    </ScrollView>
  );
}
