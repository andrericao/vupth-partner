import { useState } from "react";
import { Animated, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";

import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { LinksLegais } from "@components/LinksLegais";
import { NwButton } from "@components/nw/Button";
import { CabecalhoDaApresentacao } from "@components/apresentacao/CabecalhoDaApresentacao";
import { TituloMarcado } from "@components/apresentacao/TituloMarcado";
import { VinhetaDaApresentacao } from "@components/apresentacao/VinhetasDaApresentacao";
import {
  PASSOS_DA_APRESENTACAO,
  PRIMEIRO_PASSO,
  ULTIMO_PASSO,
  passoDaApresentacao,
} from "@lib/apresentacaoDoParceiro";
import { useApresentacaoStore } from "@store/apresentacao.store";
import { useEntrada } from "@lib/motion";

/**
 * Apresentacao de primeira abertura do parceiro: tres passos, uma ideia por
 * tela, antes da escolha de papel.
 *
 * Por que existe: o app abria direto na escolha de papel ("O que você faz
 * hoje?"), uma pergunta que so faz sentido depois que a pessoa entendeu o que
 * o app faz.
 * A apresentacao e essa introducao — curta, com o produto desenhado, e com
 * saida a vista.
 *
 * O que sustenta a escolha, em uma linha cada: um assunto por tela (carga
 * cognitiva), uma coisa colorida e uma palavra no marca-texto (isolamento), o
 * produto desenhado em vez de descrito (imagem), e "Pular" em todo passo —
 * ninguem fica preso (reatancia).
 *
 * Ela NAO pede conta: o botao do ultimo passo leva para a escolha de papel,
 * que ja oferece criar conta ou entrar.
 */
export default function ApresentacaoDoParceiro() {
  const insets = useSafeAreaInsets();
  const marcarVista = useApresentacaoStore((s) => s.marcarVista);

  // Altura do painel da arte por faixa de tela: no telefone pequeno o painel
  // encolhe para o titulo caber acima do rodape.
  const alturaDaTela = useWindowDimensions().height;
  const alturaDoPainel =
    alturaDaTela >= 900 ? 340 : alturaDaTela >= 780 ? 300 : alturaDaTela >= 700 ? 260 : 220;

  const [passo, setPasso] = useState(PRIMEIRO_PASSO);
  const atual = passoDaApresentacao(passo);
  const ultimo = passo >= ULTIMO_PASSO;

  // Cada passo entra como se a tela tivesse sido trocada: opacidade e um
  // deslize curto. Com movimento reduzido o bloco ja nasce pronto.
  const entrada = useEntrada({ chave: passo, dy: 14, duracao: 380 });

  async function sair() {
    await marcarVista();
    router.replace("/(auth)" as never);
  }

  function continuar() {
    if (!ultimo) setPasso((p) => p + 1);
    else void sair();
  }

  return (
    <View className="flex-1 bg-vupth-background">
      {/* Cabecalho fixo: o progresso e a saida precisam estar a vista o tempo
          todo, inclusive com a rolagem no fim. */}
      <View className="px-5" style={{ paddingTop: insets.top + 8 }}>
        <CabecalhoDaApresentacao
          passo={passo}
          total={PASSOS_DA_APRESENTACAO.length}
          onPular={() => void sair()}
          // No ultimo passo o proprio botao sai: um segundo caminho pro mesmo
          // lugar so somaria escolha (Hick) na hora da decisao.
          mostrarPular={!ultimo}
        />
      </View>

      {/* Rolagem obrigatoria (regra do projeto, nasceu de bug em device): a
          arte tem altura fixa e num telefone pequeno o texto passa da altura
          util. So a arte e o texto rolam; o rodape fica fixo embaixo. */}
      <ScrollView
        // `key` por passo: o passo novo nasce no topo.
        key={passo}
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        testID="apresentacao-rolagem"
      >
        <Animated.View style={[entrada, { flex: 1 }]}>
          <View className="px-4 pt-1" testID="apresentacao-painel">
            <View
              className="bg-vupth-greenTint rounded-hero items-center justify-center overflow-hidden"
              style={{ height: alturaDoPainel }}
            >
              <VinhetaDaApresentacao id={atual.id} />
            </View>
          </View>

          <View className="px-4 pt-6 gap-3">
            <TituloMarcado titulo={atual.titulo} destaque={atual.destaque} />
            <Text
              testID="apresentacao-frase"
              className="font-body text-f15 text-vupth-textSecondary"
            >
              {atual.frase}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Rodape FIXO, fora da rolagem (DS1 e entrar-atras-da-barra: duas
          correcoes por rodape dentro da rolagem). O espaco de baixo vem do
          inset real. */}
      <View
        testID="apresentacao-rodape"
        className="px-4 pt-3 gap-3"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <NwButton
          title={atual.acao}
          variant="primary"
          onPress={continuar}
          testID="apresentacao-cta"
        />
        {/* termos-sempre-no-rodape (PAR-13, Andre 14/11): os termos sao o ultimo elemento da tela. */}
        <CommitDoCodigo />
        <LinksLegais />
      </View>
    </View>
  );
}
