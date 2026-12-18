import { View, ScrollView } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@components/ScreenHeader";
import { SaldoDoProfissional } from "@components/SaldoDoProfissional";

// saldo-em-duas-abas (DEC-399): a tela do saldo, dentro de Relatorios (o mockup marca essa aba).
export default function SaldoScreen() {
  return (
    <ScrollView className="flex-1 bg-vupth-background" contentContainerStyle={{ flexGrow: 1 }}>
      <View className="flex-1 pb-12 px-4">
        <ScreenHeader title="Saldo" onBack={() => router.navigate("/(professional)/my-day" as any)} />
        <SaldoDoProfissional />
      </View>
    </ScrollView>
  );
}
