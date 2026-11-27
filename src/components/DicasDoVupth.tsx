import { Modal, ScrollView, Text, View } from "react-native";
import { vars } from "nativewind";
import { Clock, Store, Users } from "lucide-react-native";
import type { ComponentType } from "react";
import { ScreenHeader } from "@components/ScreenHeader";
import { useTema } from "@hooks/useTema";

// DICAS DO VUPTH (23/11): as promessas do parceiro num lugar so, sem poluir o dia a dia.
// Ate aqui elas ficavam girando na abertura — junto com as do cliente, que tem outro app.
// A abertura passou a ser uma frase generica (ver src/lib/dicasDaAbertura.ts) e cada
// promessa foi para o momento em que ela ajuda: a escolha de papel e esta tela.
//
// A primeira frase ("Seu cliente ve quanto tempo falta...") e a que explica o diferencial
// do produto para o profissional: a fila nao e um numero escondido, o cliente ve a espera.
type Dica = { icone: ComponentType<{ size?: number; color?: string }>; titulo: string; corpo: string };

export const DICAS_DO_VUPTH: readonly Dica[] = [
  {
    icone: Store,
    titulo: "Gerencie sua loja, profissionais e agenda",
    corpo: "A loja, quem atende e os horários ficam no mesmo lugar — você abre e fecha a loja sem depender de ninguém.",
  },
  {
    icone: Users,
    titulo: "Atenda clientes e organize sua fila",
    corpo: "A fila do dia, os encaixes e os agendamentos na mesma tela. É você quem decide a ordem.",
  },
  {
    icone: Clock,
    titulo: "Seu cliente vê quanto tempo falta para ser atendido",
    corpo: "A previsão sai da sua fila e aparece no app do cliente, que chega na hora certa em vez de esperar na porta.",
  },
];

export function DicasDoVupth({ visivel, onFechar }: { visivel: boolean; onFechar: () => void }) {
  const { cores, vars: varsDoTemaAtual } = useTema();

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={onFechar}>
      <View
        testID="dicas-do-vupth"
        className="flex-1 bg-vupth-background"
        // O Modal fica fora da árvore da tela (outra janela no aparelho, portal
        // no <body> na web): sem as variáveis do tema aqui, as classes caem no
        // claro. Mesmo tratamento do ModalBase.
        style={vars(varsDoTemaAtual)}
      >
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 40 }}>
          <View className="px-4">
            <ScreenHeader title="Dicas do Vupth" subtitle="O que o app faz por você." onBack={onFechar} />

            <View className="mt-6 gap-3">
              {DICAS_DO_VUPTH.map((d) => {
                const Icone = d.icone;
                return (
                  <View key={d.titulo} className="rounded-card bg-vupth-surface p-4" testID="dica-do-vupth">
                    <View className="flex-row items-center gap-2.5">
                      <Icone size={20} color={cores.textPrimary} />
                      <Text className="flex-1 font-display text-base text-vupth-textPrimary">{d.titulo}</Text>
                    </View>
                    <Text className="mt-2 font-body text-sm text-vupth-textSecondary">{d.corpo}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
