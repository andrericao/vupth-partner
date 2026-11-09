import { useState } from "react";
import { View, ScrollView, useWindowDimensions } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { CardDeCampanha } from "@components/CardDeCampanha";
import { idsEmQueParticipo, soDisponiveis } from "@lib/secoesDePromocoes";
import {
  campanhasAtivas,
  beneficioDaCampanha,
  validadeDaCampanha,
  estadoDoPrazo,
  type Campanha,
} from "@lib/campanhas";

// carrossel-de-campanhas-no-partner: bloco discreto na Home. Some inteiro sem
// campanha (ou se a chamada falhar); com mais de uma, rola de lado. O titulo e o
// nome que o Andre deu no Painel. O toque abre Promocoes com a campanha aberta.
// ticket-picote-so-na-esquerda (Andre, 24/10): vao de 12px entre os cards e picote so
// no lado esquerdo (sai 10px), entao um card nunca bate no vizinho.
export const ESPACO_DO_CARROSSEL = { gap: 12, paddingHorizontal: 16 } as const;

type Props = {
  listar?: () => Promise<Campanha[]>;
  /** "owner" abre Promocoes pela rota do dono. */
  de?: "owner" | "professional";
  aoTocar?: (c: Campanha) => void;
  /** promocoes-em-secoes (05/11): ids das campanhas de que a pessoa ja participa. */
  participo?: () => Promise<string[]>;
};

// promocoes-em-secoes (Andre, 05/11): o carrossel so mostra as Disponiveis. A campanha
// de que a pessoa ja participa (ou o cupom que ja ativou) e a encerrada nao entram.
export function CarrosselDeCampanhas({
  listar = campanhasAtivas,
  de = "professional",
  aoTocar,
  participo = idsEmQueParticipo,
}: Props) {
  const { width } = useWindowDimensions();
  // card-de-campanha-largura-total (Andre, 08/11): sem largura, um card so dentro do ScrollView
  // horizontal encolhia ao texto (menos da metade da tela). Agora ocupa o bloco todo, menos as
  // margens de 16, como os outros blocos da Fila; a medida vem do proprio bloco (onLayout).
  const [bloco, setBloco] = useState(width);
  const { data } = useQuery({
    queryKey: ["campanhas-ativas", de],
    queryFn: async () => {
      const [noAr, ids] = await Promise.all([listar(), participo().catch(() => [] as string[])]);
      return soDisponiveis(noAr, ids);
    },
    staleTime: 60_000,
    retry: false,
  });
  const campanhas = data ?? [];
  if (campanhas.length === 0) return null;

  const abrir = (c: Campanha) => {
    if (aoTocar) return aoTocar(c);
    // campanha-do-card-sem-participar (Andre, 07/11): abre com a campanha aberta, ja com o Participar.
    const campanha = `campanha=${encodeURIComponent(c.id)}`;
    router.push((de === "owner" ? `/(owner)/promocoes?from=owner&${campanha}` : `/(professional)/promocoes?${campanha}`) as any);
  };
  // Largura do card = medida padrao dos dois apps (Andre, 29/10): um card so ocupa a tela menos as
  // margens de 16; com varios, tela - 64 (no minimo 220).
  const largura =
    campanhas.length > 1
      ? Math.max(bloco - 64, 220)
      : Math.max(bloco - ESPACO_DO_CARROSSEL.paddingHorizontal * 2, 220);

  return (
    <View className="mt-3 mb-4" testID="campanhas-da-home" onLayout={(e) => setBloco(e.nativeEvent.layout.width)}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={ESPACO_DO_CARROSSEL}
        scrollEnabled={campanhas.length > 1}
      >
        {campanhas.map((c) => (
          <View key={c.id} testID="campanha-da-home-largura" style={{ width: largura }}>
            <CardDeCampanha
              campanha={c}
              linha={[beneficioDaCampanha(c), validadeDaCampanha(c)].filter(Boolean).join(" · ")}
              estado={estadoDoPrazo(c)}
              onPress={() => abrir(c)}
              testID="campanha-da-home"
              acessibilidade={c.name}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
