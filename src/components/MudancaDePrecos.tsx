import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NwButton } from "@components/nw/Button";
import { ModalDosTermos } from "@components/TermosEPrivacidade";
import { avisar } from "@lib/confirmar";
import { getApiErrorMessage } from "@lib/api";
import { formatarReais } from "@lib/dinheiro";
import { linkDoSaibaMaisDoPreco } from "@lib/politicaDePreco";
import { abrirLink } from "@lib/suporte";
import { buscarPolitica, darCiencia, diaDaMudanca, tituloDoAviso, CHAVE_POLITICA } from "@lib/cienciaDePreco";

/**
 * aviso-de-preco-7-dias (DEC-414): a data X e cada servico com o preco de hoje, o novo e o que o
 * profissional recebe. Orienta a ler os Termos e a rever os valores; "Entendi" so registra a leitura.
 */
export function MudancaDePrecos({ onRevisar, onEntendi }: { onRevisar: () => void; onEntendi: () => void }) {
  const qc = useQueryClient();
  const [termos, setTermos] = useState(false);
  const { data: politica, isLoading, isError } = useQuery({ queryKey: CHAVE_POLITICA, queryFn: buscarPolitica });
  const entendi = useMutation({
    mutationFn: darCiencia,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: CHAVE_POLITICA });
      onEntendi();
    },
    onError: (e) => avisar({ titulo: "Erro", mensagem: getApiErrorMessage(e, "Não foi possível registrar a leitura. Tente de novo.") }),
  });

  if (isLoading) return null;
  if (isError) {
    return (
      <Text testID="politica-erro" className="font-body text-vupth-textSecondary mt-6">
        Não foi possível carregar o aviso. Tente de novo em instantes.
      </Text>
    );
  }
  if (!politica || politica.changes.length === 0) {
    return (
      <Text testID="politica-vazia" className="font-body text-vupth-textSecondary mt-6">
        Nenhum preço seu vai mudar.
      </Text>
    );
  }
  const dia = diaDaMudanca(politica.deadline_at);

  return (
    <View className="mt-4 gap-4">
      <Text testID="politica-prazo" className="font-heading text-xl text-vupth-textPrimary">
        {tituloDoAviso(politica)}
      </Text>
      <Text testID="politica-resumo" className="font-body text-base text-vupth-textPrimary">
        Muda o que o cliente paga. Você continua recebendo o mesmo valor.
      </Text>
      {!!politica.summary && <Text className="font-body text-sm text-vupth-textSecondary">{politica.summary}</Text>}

      <View className="bg-vupth-surface rounded-card px-4">
        {politica.changes.map((c, n) => {
          const diaDela = diaDaMudanca(c.applies_at);
          return (
            <View
              key={c.service_id}
              testID={`mudanca-${c.service_id}`}
              className={`py-3 ${n > 0 ? "border-t border-vupth-border" : ""}`}
            >
              <Text className="font-heading text-sm text-vupth-textPrimary">{c.name}</Text>
              <Text className="font-body text-sm text-vupth-textPrimary mt-0.5">
                {`Hoje ${formatarReais(c.old_price)} · novo ${formatarReais(c.new_price)}`}
              </Text>
              <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">
                {`Você recebe ${formatarReais(c.pro_receives)}${diaDela && diaDela !== dia ? ` · muda em ${diaDela}` : ""}`}
              </Text>
            </View>
          );
        })}
      </View>

      <Text className="font-body text-sm text-vupth-textSecondary">
        Leia os Termos e revise os valores. Se você não mudar nada, os preços novos entram sozinhos.
      </Text>
      <NwButton title="Revisar meus serviços" variant="vupthSecondary" onPress={onRevisar} testID="politica-revisar" />
      <View className="flex-row gap-4">
        <Pressable onPress={() => setTermos(true)} hitSlop={8} accessibilityRole="link" testID="politica-termos">
          <Text className="font-body text-sm text-vupth-textSecondary underline">Ler os Termos</Text>
        </Pressable>
        <Pressable onPress={() => abrirLink(linkDoSaibaMaisDoPreco())} hitSlop={8} accessibilityRole="link" testID="politica-saiba-mais">
          <Text className="font-body text-sm text-vupth-textSecondary underline">Saiba mais no Suporte</Text>
        </Pressable>
      </View>
      {politica.acknowledged ? (
        <Text testID="politica-ciente" className="font-body text-sm text-vupth-textSecondary">
          Você já leu este aviso.
        </Text>
      ) : (
        <NwButton
          title="Entendi"
          onPress={() => entendi.mutate(politica.version)}
          isLoading={entendi.isPending}
          testID="politica-ciente-botao"
        />
      )}
      <ModalDosTermos aba={termos ? "uso" : null} onFechar={() => setTermos(false)} />
    </View>
  );
}
