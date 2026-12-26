import { View, Text, Pressable } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LinhaDoRelatorio } from "@components/LinhaDoRelatorio";
import { SeletorDePeriodo } from "@components/SeletorDePeriodo";
import { useHojeDaLoja } from "@hooks/useHojeDaLoja";
import { formatarReais } from "@lib/dinheiro";
import { CHAVE_SALDO, PERIODO_PADRAO, buscarSaldo } from "@lib/saldo";
import { useReceitaStore } from "@store/receita.store";

/**
 * O topo do Relatorios (DEC-410; "Saldo" virou "Receita do período" na DEC-478): o que ja foi pago no
 * periodo escolhido, com as linhas Serviços e Bonificação logo abaixo (DEC-477), que somam o total.
 * Sem o valor do servidor (carregando, erro ou Backend sem a rota) o cartao nao aparece. Em outro
 * periodo ele fica, com "—": sumir tiraria da pessoa o seletor para voltar.
 */
export function CartaoDoSaldo() {
  const periodo = useReceitaStore((s) => s.periodo);
  const hoje = useHojeDaLoja("profissional");
  const { data } = useQuery({
    queryKey: [CHAVE_SALDO, "balance", periodo, null],
    queryFn: () => buscarSaldo(periodo, null, hoje()),
    staleTime: 60_000,
    retry: false,
  });
  if (!data && periodo === PERIODO_PADRAO) return null;
  const total = data ? formatarReais(data.balance) : "—";
  return (
    <View>
      <Pressable
        testID="cartao-do-saldo"
        onPress={() => router.navigate("/(professional)/saldo" as any)}
        accessibilityRole="button"
        accessibilityLabel={`Receita do período, ${total}. Abrir`}
        className="flex-row items-center justify-between bg-vupth-greenTint rounded-card p-4 mt-4 active:opacity-70"
      >
        <View>
          <Text className="font-body text-sm text-vupth-onGreenTint">Receita do período</Text>
          <Text testID="cartao-do-saldo-valor" className="font-display text-xl text-vupth-onGreenTint">
            {total}
          </Text>
        </View>
        <Text className="font-heading text-xl text-vupth-onGreenTint">›</Text>
      </Pressable>
      <SeletorDePeriodo />
      <LinhaDoRelatorio rotulo="Serviços" valor={data?.services} rota="/(professional)/servicos-recebidos" testID="linha-servicos" />
      <LinhaDoRelatorio rotulo="Bonificação" valor={data?.bonus} rota="/(professional)/bonificacao" testID="linha-bonificacao" />
    </View>
  );
}
