import { View, Text, Switch } from "react-native";
import { useTema } from "@hooks/useTema";

// DS3 (c) — "aceitando novos clientes".
//
// Nao e um estado MEU (isso e a pilula), e uma propriedade da FILA. Fica FIXA
// acima dos cards de atendimento (aceitando-novos-fixo, Andre 15/10): no pe da
// lista ela descia a cada card acrescentado.
//
// A forma (linha em `surface`, titulo + legenda + chave) vem do unico lugar do
// arquivo de design onde isso foi desenhado: o quadro "ANTIGO · Partner Hoje",
// marcado como referencia abandonada. Aproveitamos a LINHA; o switch de "Loja
// aberta" que vinha ao lado dela nao existe mais — desde 2026-07-24 a loja e
// derivada do status de quem trabalha nela, ninguem abre na mao.
type Props = {
  aceitando: boolean;
  /** Quem trabalha só com agenda fecha a agenda de hoje, e não a fila (DEC-583). */
  soAgenda?: boolean;
  onToggle: () => void;
};

// botoes-no-topo-da-fila (Andre, 22/10): a chave sobe para o topo da Fila; desde
// o fila-cabecalho-corrigido (22/10) fica logo abaixo do titulo "Lista de Espera". A legenda volta a
// aparecer embaixo da chave: esta no mockup de dia fechado, aprovado em 25/12 (DEC-533).
export function AceitandoNovos({ aceitando, soAgenda = false, onToggle }: Props) {
  const { interruptor } = useTema();
  const rotulo = soAgenda ? "Agenda liberada" : "Libera a fila";
  const [aberta, fechada] = soAgenda ? [AGENDA_ABERTA, AGENDA_FECHADA] : [LEGENDA_ABERTA, LEGENDA_FECHADA];
  const legenda = aceitando ? aberta : fechada;
  return (
    <View>
      <View className="flex-row items-center gap-2 self-start">
        <Text className="font-heading text-xs text-vupth-textPrimary">{rotulo}</Text>
        <Switch
          testID="aceitando-novos"
          value={aceitando}
          onValueChange={onToggle}
          accessibilityLabel={rotulo}
          accessibilityHint={legenda}
          {...interruptor}
        />
      </View>
      <Text testID="aceitando-novos-legenda" className="font-body text-xs text-vupth-textSecondary">{legenda}</Text>
    </View>
  );
}

export const LEGENDA_ABERTA = "Clientes novos podem entrar na fila.";
export const LEGENDA_FECHADA = "Fechada para clientes novos. Quem já está na fila continua.";
export const AGENDA_ABERTA = "Clientes novos podem agendar para hoje.";
export const AGENDA_FECHADA = "Hoje está fechado para clientes novos. Quem já agendou continua.";
