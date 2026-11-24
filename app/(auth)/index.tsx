import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinksLegais } from "@components/LinksLegais";
import { router } from "expo-router";
import { Store, User, ChevronRight } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { getRoleCardRoute } from "@lib/routing";
import { CommitDoCodigo } from "@components/CommitDoCodigo";
import { useAuthStore } from "@store/auth.store";
import { useTema } from "@hooks/useTema";

type Papel = {
  role: "owner" | "professional";
  icone: LucideIcon;
  titulo: string;
  descricao: string;
  /** O papel de dono e o destaque: e quem traz o estabelecimento pro app. */
  destaque?: boolean;
};

const PAPEIS: Papel[] = [
  {
    role: "owner",
    icone: Store,
    titulo: "Sou dono de loja",
    // A descricao diz o que MUDA no dia, nao o que o app tem (lista de recurso
    // nao ajuda a escolher: as duas servem para os dois papeis).
    descricao: "A loja, a equipe e a agenda no mesmo lugar",
    destaque: true,
  },
  {
    role: "professional",
    icone: User,
    titulo: "Sou profissional",
    descricao: "Sua fila do dia, na ordem que você quiser",
  },
];

/**
 * Entrada do app. Ela atende DUAS pessoas diferentes, e tratar as duas como a
 * mesma era um beco sem saida:
 *
 *  · quem nao tem conta -> escolhe o papel e vai CRIAR conta
 *  · quem JA tem conta (o cliente do outro app, que agora vai abrir loja) ->
 *    escolhe o que quer criar e vai direto pro onboarding
 *
 * O BECO: quem ja tinha conta so de CLIENT tocava "Ja tem conta? Entrar",
 * logava, e o `getPostLoginRoute` — sem papel de parceiro e sem intencao —
 * devolvia `/(auth)`, esta mesma tela. Quicava pra sempre. O caminho pelo
 * CADASTRAR funcionava (o `register` preserva o `?role=`); so o de quem ja era
 * cliente estava morto, que e exatamente o caso que o produto quer atender.
 *
 * A conta e a MESMA nos dois apps (mesmo /auth/login, mesmo User no backend);
 * o que muda e ganhar o papel, e papel se ganha criando a entidade — loja ou
 * perfil profissional. Por isso, pra quem ja esta logado, o cartao leva ao
 * onboarding e nao ao cadastro.
 *
 * O rodape (Entrar, termos e privacidade) e FIXO e fica FORA da rolagem. Dentro
 * dela, o botao rolava junto e, em aparelho com barra de gestos, parava atras
 * da barra do sistema (DS1 e `entrar-atras-da-barra`: duas correcoes por rodape
 * dentro da rolagem). O espaco de baixo vem do inset real — um `pb` fixo nao
 * conhece a barra do aparelho.
 */
export default function RoleChoiceScreen() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const insets = useSafeAreaInsets();
  const { cores } = useTema();

  return (
    <View className="flex-1 bg-vupth-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 48 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Sem a marca solta em cima: a pessoa viu o V na abertura, e aqui ele so
            empurrava a pergunta para baixo. A pergunta e sobre ELA, nao sobre o
            app ("como voce vai usar" pede que ela imagine o futuro com um app
            que acabou de conhecer). */}
        <View className="px-4 gap-3 mb-10">
          <Text
            testID="entrada-titulo"
            className="font-display text-f30 leading-[32px] text-vupth-textPrimary"
          >
            {isAuthenticated ? "O que você quer criar?" : "O que você faz hoje?"}
          </Text>
          <Text className="font-body text-f15 text-vupth-textSecondary">
            {isAuthenticated
              ? "É a mesma conta que você já usa — não precisa criar outra."
              : // A duvida numero um aqui e "e se eu escolher errado?" — e o app
                // aceita os dois papeis. Dizer isso derruba o custo da escolha.
                "A conta é a mesma. Dá pra ser os dois a qualquer momento."}
          </Text>
        </View>

        {/* Cartoes em vez de dois botoes empilhados: a escolha tem consequencia
            (papeis diferentes, apps diferentes por dentro) e a descricao e o que
            permite decidir sem ter de adivinhar pelo titulo. */}
        <View className="px-4 gap-3">
          {PAPEIS.map((p) => {
            const Icone = p.icone;
            // O cartao de destaque e green: o par dele e `onGreen`. O outro e surface:
            // `textPrimary`. Forest como texto, no escuro, e forest sobre a surface (1:1).
            const corDoTexto = p.destaque ? cores.onGreen : cores.textPrimary;
            return (
              <Pressable
                key={p.role}
                onPress={() => router.push(getRoleCardRoute(isAuthenticated, p.role) as any)}
                className={`flex-row items-center gap-3.5 p-[18px] rounded-card ${
                  p.destaque
                    ? "bg-vupth-green active:bg-vupth-success"
                    : "bg-vupth-surface active:bg-vupth-border"
                }`}
                accessibilityRole="button"
                testID={`role-${p.role}`}
              >
                <Icone size={24} color={corDoTexto} />
                <View className="flex-1 gap-0.5">
                  <Text
                    className={`font-display text-base ${p.destaque ? "text-vupth-onGreen" : "text-vupth-textPrimary"}`}
                  >
                    {p.titulo}
                  </Text>
                  <Text
                    className={`font-body text-xs ${
                      p.destaque ? "text-vupth-onGreen opacity-70" : "text-vupth-textSecondary"
                    }`}
                  >
                    {p.descricao}
                  </Text>
                </View>
                <ChevronRight size={20} color={corDoTexto} />
              </Pressable>
            );
          })}
        </View>

        {/* Quem ja tem conta e o caso menos comum: vira texto, logo abaixo dos
            cartoes em vez de pilula no rodape. Assim a tela tem DUAS acoes (os
            dois cartoes) e uma saida discreta, e nao tres botoes do mesmo peso.
            Os 44 de area de toque continuam (Fitts). */}
        {!isAuthenticated && (
          <Pressable
            onPress={() => router.push("/(auth)/login" as any)}
            testID="go-login"
            accessibilityRole="button"
            className="self-center mt-4 py-3 px-4 active:opacity-60"
          >
            <Text className="font-heading text-f14 text-vupth-textPrimary underline">
              Já tenho conta
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <View testID="entrada-rodape" className="px-4 pt-3 gap-4" style={{ paddingBottom: insets.bottom + 16 }}>
        {/* termos-sempre-no-rodape (PAR-13, Andre 14/11): os termos sao o ultimo elemento da tela. */}
        <CommitDoCodigo />
        <LinksLegais />
      </View>
    </View>
  );
}
