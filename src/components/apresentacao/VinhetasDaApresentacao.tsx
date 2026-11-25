import { Text, View } from "react-native";
import { Bell, CalendarDays, Phone, Store, Users } from "lucide-react-native";

import { useTema } from "@hooks/useTema";
import type { IdDoPassoDoParceiro } from "@lib/apresentacaoDoParceiro";

// As tres vinhetas da apresentacao. Cada uma mostra o PRODUTO num momento
// concreto, em vez de um icone generico: o parceiro reconhece a tela que vai
// encontrar depois (superioridade da imagem — o que se ve se lembra, o que se
// le se esquece). Tudo desenhado com as pecas do app: nenhuma foto de banco de
// imagem escolhendo a cara da marca no lugar de nos.
//
// Os numeros ("3 na fila", "25 min") sao de uma loja de mentira, como no cartao
// de um folheto.

const LARGURA_DO_CARTAO = 300;

function Cartao({ children, testID }: { children: React.ReactNode; testID: string }) {
  return (
    <View
      testID={testID}
      className="bg-vupth-background rounded-card p-4 gap-3"
      style={{ width: LARGURA_DO_CARTAO }}
    >
      {children}
    </View>
  );
}

function Divisor() {
  return <View className="h-px bg-vupth-border opacity-60" />;
}

/** Bolinha de "aberto agora". Sem pulso: aqui e ilustracao, nao status ao vivo. */
function PontoDeAberto() {
  return <View className="w-1.5 h-1.5 rounded-full bg-vupth-success" />;
}

/** Uma linha "icone + rotulo -> valor". */
function LinhaDeTudo({
  Icone,
  rotulo,
  valor,
  cor,
}: {
  Icone: typeof Store;
  rotulo: string;
  valor: string;
  cor: string;
}) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Icone size={18} color={cor} />
      <Text className="flex-1 font-heading text-f13 text-vupth-textPrimary">{rotulo}</Text>
      <Text className="font-body text-f11 text-vupth-textSecondary">{valor}</Text>
    </View>
  );
}

/**
 * Passo 1 — a loja, quem atende e a agenda num cartao so. E a promessa que o
 * dono entende de imediato: para de depender de caderno, planilha e grupo.
 */
export function VinhetaDeTudo() {
  const { cores } = useTema();
  return (
    <Cartao testID="vinheta-tudo">
      <View className="flex-row items-center justify-between">
        <Text className="font-heading text-f14 text-vupth-textPrimary">Barbearia do Zé</Text>
        <View className="flex-row items-center gap-1.5">
          <PontoDeAberto />
          <Text className="font-body text-f11 text-vupth-textSecondary">aberto</Text>
        </View>
      </View>

      <Divisor />

      <LinhaDeTudo Icone={Store} rotulo="Loja" valor="1 unidade" cor={cores.textPrimary} />
      <LinhaDeTudo Icone={Users} rotulo="Equipe" valor="3 profissionais" cor={cores.textPrimary} />
      <LinhaDeTudo Icone={CalendarDays} rotulo="Agenda" valor="6 hoje" cor={cores.textPrimary} />
    </Cartao>
  );
}

const FILA_DO_DIA = [
  { nome: "João", servico: "Corte", espera: "agora" },
  { nome: "Pedro", servico: "Barba", espera: "12 min" },
  { nome: "Lucas", servico: "Corte", espera: "25 min" },
] as const;

/**
 * Passo 2 — a fila do dia com a ordem na frente. O que o parceiro faz de
 * verdade, de hora em hora: chamar o proximo.
 */
export function VinhetaDaFila() {
  return (
    <Cartao testID="vinheta-fila">
      <View className="flex-row items-center justify-between">
        <Text className="font-heading text-f14 text-vupth-textPrimary">Fila do dia</Text>
        <Text className="font-body text-f11 text-vupth-textSecondary">3 pessoas</Text>
      </View>

      <Divisor />

      {FILA_DO_DIA.map((pessoa, i) => (
        <View key={pessoa.nome} className="flex-row items-center gap-2.5">
          <Text className="font-mono text-f13 text-vupth-textSecondary">{i + 1}</Text>
          <Text className="flex-1 font-heading text-f13 text-vupth-textPrimary">{pessoa.nome}</Text>
          <Text className="font-body text-f11 text-vupth-textSecondary">{pessoa.servico}</Text>
          <Text className="font-mono text-f11 text-vupth-textPrimary">{pessoa.espera}</Text>
        </View>
      ))}

      {/* A pilula do "Chamar" e neutra, nao verde: a unica acao primaria da
          tela e o "Continuar" do rodape, e duas pilulas verdes fariam a
          ilustracao parecer clicavel. `surfaceAlt` e nao `forest`: no escuro o
          forest E a surface, e a pilula sumia dentro do cartao. */}
      <View className="bg-vupth-surfaceAlt rounded-full py-2.5 items-center">
        <Text className="font-heading text-f13 text-vupth-textPrimary">Chamar próximo</Text>
      </View>
    </Cartao>
  );
}

/**
 * Passo 3 — o diferencial: a espera que o parceiro ve e a mesma que o cliente
 * ve. O numero e o mesmo dos dois lados, e e por isso que o cliente chega na
 * hora em vez de esperar na porta.
 */
export function VinhetaDaHora() {
  const { cores } = useTema();
  return (
    <Cartao testID="vinheta-hora">
      <View className="gap-1">
        <Text className="font-mono text-f10 tracking-[1px] text-vupth-textSecondary">
          ESPERA PREVISTA
        </Text>
        <Text className="font-mono text-f30 text-vupth-textPrimary">25 min</Text>
      </View>

      <Divisor />

      <View className="flex-row items-center gap-2.5">
        <Phone size={16} color={cores.textPrimary} />
        <Text className="flex-1 font-body text-f13 text-vupth-textSecondary">
          O cliente vê isso no app dele
        </Text>
      </View>
      <View className="flex-row items-center gap-2.5">
        <Bell size={16} color={cores.textPrimary} />
        <Text className="flex-1 font-body text-f13 text-vupth-textSecondary">
          e chega quando falta 10 min
        </Text>
      </View>
    </Cartao>
  );
}

/** A vinheta do passo `id`. */
export function VinhetaDaApresentacao({ id }: { id: IdDoPassoDoParceiro }) {
  if (id === "tudo") return <VinhetaDeTudo />;
  if (id === "fila") return <VinhetaDaFila />;
  return <VinhetaDaHora />;
}
