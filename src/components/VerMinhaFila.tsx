import { useEffect } from "react";
import { Pressable, Text } from "react-native";
import { useAuthStore } from "@store/auth.store";
import { useProfessionalStore } from "@store/professional.store";
import { trocarDePerfil } from "@store/trocaDePerfil.store";
import { esperandoPorVoce, temOsDoisPerfis } from "@lib/perfilAtual";
import type { ProfessionalWithQueue } from "@lib/types";

/** Em Filas, o proprietario que tambem atende abre a propria fila (DEC-516). */
export function VerMinhaFila({ profissionais }: { profissionais: ProfessionalWithQueue[] }) {
  const doisPerfis = temOsDoisPerfis(useAuthStore((s) => s.user?.roles));
  const meuId = useProfessionalStore((s) => s.professional?.id);

  // Quem entrou direto como proprietario ainda nao tem o proprio cadastro de profissional carregado.
  useEffect(() => {
    if (doisPerfis && !meuId) useProfessionalStore.getState().fetchMe().catch(() => {});
  }, [doisPerfis, meuId]);

  if (!doisPerfis) return null;
  // Fora da equipe desta loja (atende em outra): o botao fica, sem numero.
  const eu = meuId ? profissionais.find((p) => p.id === meuId) : undefined;
  const espera = esperandoPorVoce(eu?.waiting_list.length);

  return (
    <Pressable
      testID="ver-minha-fila"
      accessibilityRole="button"
      onPress={() => trocarDePerfil("dono")}
      className="bg-vupth-green rounded-full items-center justify-center px-4 py-3 min-h-[48px] mb-3 active:opacity-80"
    >
      <Text className="font-heading text-f15 text-vupth-onGreen text-center">Ver minha fila como profissional</Text>
      {espera && <Text className="font-body text-f12 text-vupth-onGreen text-center">{espera}</Text>}
    </Pressable>
  );
}
