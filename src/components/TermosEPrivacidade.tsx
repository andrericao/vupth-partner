import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { ScreenHeader } from "@components/ScreenHeader";

// termos-telas-no-app (PAR-2, DEC-207, André 14/11): o Partner tem a tela propria de Termos e
// Privacidade, com as abas Termos de Uso e Privacidade (igual a do Client, DEC-205), para o dono e
// o profissional. O texto e o MESMO da parte "Profissional e dono (app Vupth Parceiros)" de
// suporte.vupth.com/termos e /privacidade: um texto por tipo de usuario; a fonte e o Suporte, que
// avisa por Solicitadas quando mudar. Sem os "Veja ..." do site (sao links para os artigos).
//
// ⚠️ TEXTO JURIDICO — nao e copy de produto. Nao mexer no texto por estilo: so copiando o do Suporte.

export type Aba = "uso" | "privacidade";

type Secao = { titulo: string; corpo: string };
type Grupo = { grupo: string; secoes: Secao[] };

export const VERSAO_DO_TEXTO = "Versão de 14 de novembro de 2026, a mesma de suporte.vupth.com";

export const TERMOS: Grupo[] = [
  {
    grupo: "Profissional e dono",
    secoes: [
      {
        titulo: "1. Aceitação",
        corpo: "Ao usar a Vupth você concorda com estes termos. Se não concordar, não utilize o aplicativo.",
      },
      {
        titulo: "2. O serviço",
        corpo:
          "A Vupth conecta clientes a barbearias, salões e estúdios de beleza, permitindo entrar em filas de atendimento de forma remota.",
      },
      {
        titulo: "3. Sua conta",
        corpo: "Você é responsável por manter seus dados corretos e pela segurança da sua senha.",
      },
      {
        titulo: "4. Preços e recebimento",
        corpo:
          "Os valores que você define em Meus serviços e preços são seus. Com chave Pix cadastrada, o cliente paga direto a você; ao finalizar o atendimento, confira no seu banco antes de confirmar que recebeu.",
      },
      {
        titulo: "5. Política de preços",
        corpo:
          "Quando a política de preços muda, você tem 7 dias para dar ciência no app. Sem a ciência, não é possível abrir a fila nem a loja até confirmar.",
      },
      {
        titulo: "6. Encerrar a conta",
        corpo:
          "Você pode excluir a conta pelo aplicativo. O dono só exclui a conta depois que a loja for apagada ou passada para outra pessoa da equipe.",
      },
    ],
  },
];

export const PRIVACIDADE: Grupo[] = [
  {
    grupo: "Profissional e dono",
    secoes: [
      {
        titulo: "1. Quem somos",
        corpo:
          "A Vupth é mantida pela empresa Os Paulo's, responsável pelos seus dados. Esta política vale para o app do cliente e para o app do profissional (Vupth Parceiros). Contato: contato@vupth.com.",
      },
      {
        titulo: "2. Com quem compartilhamos",
        corpo:
          "Só com os serviços que fazem o app funcionar: a hospedagem do servidor e do banco de dados, o envio de notificações (Google Firebase e Expo) e o envio de e-mails, como o código de recuperação de senha. Não vendemos seus dados.",
      },
      {
        titulo: "3. Notificações",
        corpo:
          "Se você autorizar, enviamos avisos sobre a fila. Você pode desligar a qualquer momento nas configurações do celular.",
      },
      {
        titulo: "4. Por quanto tempo guardamos",
        corpo:
          'Enquanto a sua conta existir. Ao excluir a conta, seus dados pessoais são apagados; os atendimentos já feitos continuam no histórico, como "usuário removido". As cópias de segurança são apagadas em até 30 dias, e uma restauração não traz de volta quem excluiu a conta. Os registros de acesso (data, hora e IP) ficam pelo tempo exigido em lei (Marco Civil da Internet, art. 15).',
      },
      {
        titulo: "5. Seus direitos",
        corpo:
          "Pela LGPD, você pode ver, corrigir e apagar seus dados, sem pedir a ninguém: corrija no app (Perfil) e exclua a conta quando quiser, pelo app ou pela web. Quem confirma é você, com o e-mail cadastrado na conta e a sua senha.",
      },
      {
        titulo: "6. O que coletamos",
        corpo:
          "Além dos dados da conta, a foto, os serviços, os preços e os horários que você cadastra, e a chave Pix, se você cadastrar uma.",
      },
      {
        titulo: "7. O que o cliente vê",
        corpo:
          "O cliente vê o seu nome, a foto, os serviços e os preços da loja e, na hora de pagar, a sua chave Pix.",
      },
    ],
  },
  {
    grupo: "Este site de ajuda",
    secoes: [
      {
        titulo: "suporte.vupth.com",
        corpo:
          'Aqui não há cookies nem rastreadores. No formulário Fale com a gente, usamos o seu nome e e-mail só para responder. No "Este artigo ajudou?", guardamos o voto com o endereço de internet cifrado, só para contar um voto por pessoa.',
      },
    ],
  },
];

const ABAS: [Aba, string][] = [
  ["uso", "Termos de Uso"],
  ["privacidade", "Privacidade"],
];

/** A tela com as duas abas. `onBack` fecha (no modal) ou volta. */
export function TermosEPrivacidade({ abaInicial = "uso", onBack }: { abaInicial?: Aba; onBack?: () => void }) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const grupos = aba === "uso" ? TERMOS : PRIVACIDADE;

  return (
    <ScrollView
      className="flex-1 bg-vupth-background"
      contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
      testID="termos-e-privacidade"
    >
      <View className="px-4">
        <ScreenHeader title="Termos e Privacidade" onBack={onBack} />

        <View className="flex-row bg-vupth-surface rounded-full p-1 gap-0.5">
          {ABAS.map(([key, rotulo]) => {
            const ativa = aba === key;
            return (
              <Pressable
                key={key}
                testID={`aba-${key}`}
                onPress={() => setAba(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: ativa }}
                className={`flex-1 items-center justify-center py-2 rounded-full active:opacity-70 ${
                  ativa ? "bg-vupth-selecionado" : ""
                }`}
              >
                <Text
                  numberOfLines={1}
                  className={`font-heading text-sm ${ativa ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}
                >
                  {rotulo}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="pt-6 gap-5">
          {grupos.map((g) => (
            <View key={g.grupo} className="gap-4">
              <Text className="font-heading text-sm text-vupth-textSecondary">{g.grupo}</Text>
              {g.secoes.map((s) => (
                <View key={s.titulo} className="gap-1.5">
                  <Text className="font-heading text-base text-vupth-textPrimary">{s.titulo}</Text>
                  <Text className="font-body text-sm leading-5 text-vupth-textSecondary">{s.corpo}</Text>
                </View>
              ))}
            </View>
          ))}
          <Text className="font-mono text-xs text-vupth-textSecondary mt-2">{VERSAO_DO_TEXTO}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

/** A tela por cima da tela atual (fora das rotas: vale tambem na entrada, antes do login). */
export function ModalDosTermos({ aba, onFechar }: { aba: Aba | null; onFechar: () => void }) {
  return (
    <Modal visible={aba !== null} animationType="slide" onRequestClose={onFechar}>
      {aba && (
        <View className="flex-1 bg-vupth-background" testID="termos-no-app">
          <TermosEPrivacidade abaInicial={aba} onBack={onFechar} />
        </View>
      )}
    </Modal>
  );
}
