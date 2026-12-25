import { View, Text, Pressable } from "react-native";
import { horaComFuso } from "@lib/fusoDaLoja";
import { formatCurrency } from "@utils/summaryCalculations";
import {
  encaixesEncerrados,
  encaixesEsperandoOCliente,
  encaixesParaResponder,
  type PedidoDeEncaixe,
} from "@lib/fitIn";

// encaixe-tela-do-profissional (PAR-8, DEC-190, mockup tela 4): Perfil → Encaixes, os pedidos do
// dia por estado. A contraproposta do cliente volta para Responder; se ele desistir, Encerrados.

const ESTADO: Record<string, string> = {
  ACCEPTED: "aceito",
  DECLINED: "recusado",
  CANCELLED: "o cliente desistiu",
  EXPIRED: "venceu sem resposta",
};

function linhaDo(p: PedidoDeEncaixe, secao: "responder" | "esperando" | "encerrados", fuso?: string | null): string {
  const hora = horaComFuso(p.desiredTime, fuso);
  if (secao === "esperando") return "sua contraproposta";
  if (secao === "encerrados") return ESTADO[p.status] ?? p.status.toLowerCase();
  if (p.status === "COUNTERED") return "contraproposta do cliente";
  return hora ? `quer chegar às ${hora}` : "quer um encaixe";
}

function Secao({
  titulo,
  itens,
  secao,
  onAbrir,
  fuso,
}: {
  titulo: string;
  itens: PedidoDeEncaixe[];
  secao: "responder" | "esperando" | "encerrados";
  onAbrir: (id: string) => void;
  fuso?: string | null;
}) {
  if (itens.length === 0) return null;
  return (
    <View testID={`encaixes-${secao}`} className="gap-2">
      <Text className="font-body text-f11 font-bold tracking-wider text-vupth-textSecondary">
        {`${titulo} · ${itens.length}`}
      </Text>
      {itens.map((p) => {
        const conteudo = (
          <View className="flex-row items-center justify-between gap-3 bg-vupth-surface rounded-xl px-3.5 py-3">
            <View className="flex-1">
              <Text className="font-heading text-sm text-vupth-textPrimary">
                {`${p.clientName ?? "Cliente"} · + ${formatCurrency(p.currentExtra)}`}
              </Text>
              <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{linhaDo(p, secao, fuso)}</Text>
            </View>
            {secao === "responder" && p.status === "PENDING" ? (
              <View className="bg-vupth-accentPeach rounded-full px-2 py-0.5">
                <Text className="font-body text-f11 font-bold text-vupth-onAccentPeach">Novo</Text>
              </View>
            ) : null}
          </View>
        );
        return secao === "responder" ? (
          <Pressable
            key={p.id}
            testID={`encaixe-item-${p.id}`}
            accessibilityRole="button"
            onPress={() => onAbrir(p.id)}
            className="active:opacity-80"
          >
            {conteudo}
          </Pressable>
        ) : (
          <View key={p.id} testID={`encaixe-item-${p.id}`}>
            {conteudo}
          </View>
        );
      })}
    </View>
  );
}

export function ListaDeEncaixes({
  pedidos,
  onAbrir,
  fuso,
}: {
  pedidos: PedidoDeEncaixe[];
  onAbrir: (id: string) => void;
  /** O fuso da loja (DEC-519); ausente = Brasilia. */
  fuso?: string | null;
}) {
  if (pedidos.length === 0) {
    return (
      <Text testID="encaixes-vazio" className="font-body text-sm text-vupth-textSecondary mt-2">
        Nenhum pedido de encaixe hoje.
      </Text>
    );
  }
  return (
    <View className="gap-5">
      <Secao titulo="RESPONDER" itens={encaixesParaResponder(pedidos)} secao="responder" onAbrir={onAbrir} fuso={fuso} />
      <Secao titulo="ESPERANDO O CLIENTE" itens={encaixesEsperandoOCliente(pedidos)} secao="esperando" onAbrir={onAbrir} fuso={fuso} />
      <Secao titulo="ENCERRADOS HOJE" itens={encaixesEncerrados(pedidos)} secao="encerrados" onAbrir={onAbrir} fuso={fuso} />
    </View>
  );
}
