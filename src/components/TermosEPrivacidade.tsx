import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { vars } from "nativewind";
import { useTema } from "@hooks/useTema";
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

export const VERSAO_DO_TEXTO = "Versão de 15 de novembro de 2026 (prazos provisórios), a mesma de suporte.vupth.com";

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
          // texto-dos-termos (Suporte #13, 5d1205d, DEC-351): o mesmo de suporte.vupth.com.
          "Os valores que você define em Meus serviços e preços são o que você quer receber; o cliente paga esse valor mais as taxas do meio de pagamento e do Vupth. Enquanto o pagamento pelo app não estiver ligado, o cliente paga direto a você, pela chave Pix cadastrada; ao finalizar o atendimento, confira no seu banco antes de confirmar que recebeu.\n\n" +
          "Com o pagamento pelo app ligado, o gateway Asaas divide cada cobrança: você recebe o valor que definiu, e as taxas, que são pagas por você, são descontadas do que o cliente pagou. Se você receber fora do app (Recebi), as taxas desse serviço ficam como dívida com o Vupth, abatida dos próximos pagamentos pelo app em até R$ 5,00 por serviço; a partir de R$ 25,00 o app avisa e gera um Pix de cobrança.\n\n" +
          "Para receber pelo app é preciso informar o CPF em até 7 dias depois de ler estes termos. Passado o prazo sem CPF, não é possível abrir a loja nem a fila.",
      },
      {
        titulo: "5. Política de preços",
        corpo:
          "Quando a política de preços muda, você tem 7 dias para dar ciência no app. Sem a ciência, não é possível abrir a fila nem a loja até confirmar.",
      },
      {
        titulo: "6. Encerrar a conta",
        corpo:
          "Você pode excluir a conta pelo aplicativo. O dono só exclui a conta depois que a loja for apagada ou passada para outra pessoa da equipe. Ao excluir a conta, seus dados pessoais são apagados, exceto o que a lei manda guardar; o atendimento continua para as outras partes, sem identificar você.",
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
          "A Vupth é mantida por André Henrique de Oliveira Paulo, pessoa física, responsável pelos seus dados. Esta política vale para o app do cliente e para o app do profissional (Vupth Parceiros). Contato: contato@vupth.com.",
      },
      {
        titulo: "2. Com quem compartilhamos",
        corpo:
          "Só com os serviços que fazem o app funcionar: a hospedagem do servidor e do banco de dados, o envio de notificações (Google Firebase e Expo) e o envio de e-mails, como o código de recuperação de senha, e, quando o pagamento pelo app estiver ligado, o gateway de pagamento Asaas, que processa o pagamento. Não vendemos seus dados.",
      },
      {
        titulo: "3. Notificações",
        corpo:
          "Se você autorizar, enviamos avisos sobre a fila. Você pode desligar a qualquer momento nas configurações do celular.",
      },
      {
        titulo: "4. Por quanto tempo guardamos",
        corpo: [
          "Prazos provisórios, até a revisão de um advogado.",
          "Conta, cadastro e aparelho: enquanto a sua conta existir.",
          "Atendimentos, pagamentos, multas, localização e comunicações: o que ocorrer primeiro, a vida útil da conta ou 7 anos da coleta, para impostos, exigências legais e defesa em processo. Passado o prazo, o registro é eliminado ou anonimizado.",
          "Registros de acesso (data, hora e IP): 6 meses, como manda o Marco Civil da Internet (art. 15).",
          "Ao excluir a conta: apagamos os seus dados pessoais em até 30 dias, exceto o necessário para segurança, prevenção de fraude, exigência legal, pendências (multa, pagamento ou contestação não resolvidos) e litígio.",
          "O atendimento fica para as outras partes (a loja, o profissional e o cliente), sem identificar quem saiu: os dados pessoais de quem saiu são trocados por um texto aleatório, parecido com um código, que não leva até a pessoa. A foto é apagada.",
          "Cópias de segurança: apagadas em até 30 dias, e uma restauração não traz de volta quem excluiu a conta.",
        ].join("\n"),
      },
      {
        titulo: "5. Seus direitos",
        corpo: [
          "Pela LGPD, você pode:",
          "• ter acesso aos seus dados e corrigi-los;",
          "• pedir a eliminação ou a anonimização dos dados, e o bloqueio dos que forem desnecessários;",
          "• se opor a um uso dos seus dados;",
          "• saber com quem compartilhamos os seus dados;",
          "• pedir a revisão de uma decisão tomada só por sistema automático;",
          "• recorrer à ANPD (Autoridade Nacional de Proteção de Dados).",
          "Corrija os dados no app (Perfil) e exclua a conta quando quiser, pelo app ou pela web; quem confirma é você, com o e-mail cadastrado na conta e a sua senha. Para os outros pedidos, escreva para contato@vupth.com; respondemos em até 15 dias.",
        ].join("\n"),
      },
      {
        titulo: "6. O que coletamos, para que e com quem compartilhamos",
        corpo: [
          "Cada dado tem uma finalidade. A base legal é a da LGPD, art. 7. Os dados da pessoa são separados dos dados da loja: a loja é pública por natureza, para o cliente achá-la.",
          "Dados da pessoa",
          "E-mail e senha (obrigatórios): entrar, recuperar a senha e receber convites de vínculo e de posse da loja. Só a Vupth vê o e-mail (o dono vê o de quem ele convida); a senha é guardada de forma que ninguém a lê. Base: execução de contrato.",
          "Nome: o cliente saber quem atende e os relatórios do dono (quem atendeu, quem recebeu). O cliente e o dono da loja veem. Base: execução de contrato.",
          "Apelido, foto e telefone de contato (opcionais, por sua escolha): o cliente achar e reconhecer você. O cliente e o dono veem. Você pode tirar quando quiser, no app. Base: consentimento.",
          "CPF (opcional; obrigatório depois que o pagamento pelo app é ligado): receber pagamentos pelo app, pelo gateway Asaas, e cumprir obrigações fiscais. Guardado cifrado; só a Vupth e o gateway o veem. Base: execução de contrato e obrigação legal.",
          "Chave Pix (opcional): o cliente pagar direto a você. O cliente que vai pagar a vê. Base: execução de contrato.",
          "Código de notificação do aparelho (opcional): avisar novo cliente na fila, convites e pagamentos. Só a Vupth o vê; o Google Firebase e o Expo entregam o aviso. Base: consentimento.",
          "Atendimentos, valores, dívidas e avaliações recebidas: relatórios seus e do dono, e repasses. Você e o dono da loja veem. Base: execução de contrato.",
          "Relato de erro (Sentry), sem IP nem dado pessoal, e o feedback que você envia: corrigir defeitos. Base: legítimo interesse.",
          "Dados da loja (públicos para qualquer cliente)",
          "Nome, endereço, telefone, Instagram, horários, serviços, preços e fotos: a loja aparecer na busca e o cliente chegar. Base: execução de contrato.",
          "Localização do aparelho (opcional, só em “Usar minha localização”): preencher o endereço e gravar a coordenada da loja, sem a qual ela não aparece na busca por proximidade. Usamos uma vez; a localização do aparelho não fica guardada. Base: consentimento.",
          "Estudos estatísticos. Além da finalidade de cada dado, usamos os dados que o app pede para estudos estatísticos sobre o uso do serviço. Nesses estudos, não divulgamos dados que identifiquem você.",
        ].join("\n"),
      },
      {
        titulo: "7. O que o cliente vê",
        corpo:
          "O cliente vê o seu nome, a foto, os serviços e os preços da loja e, na hora de pagar, a sua chave Pix. O apelido e o telefone de contato aparecem só se você os cadastrar.",
      },
      {
        titulo: "8. Quem da Vupth acessa os seus dados",
        corpo:
          "A equipe Vupth acessa os dados só pelo painel interno, com login, segundo fator de segurança, permissão por tela e registro de cada ação.",
      },
      {
        titulo: "9. Fale com o encarregado",
        corpo:
          "Para exercer um direito ou tirar uma dúvida sobre os seus dados, escreva para contato@vupth.com.",
      },
    ],
  },
  {
    grupo: "Este site de ajuda",
    secoes: [
      {
        titulo: "suporte.vupth.com",
        corpo:
          'Aqui não há cookies nem rastreadores. No formulário Fale com a gente, usamos o seu nome e e-mail só para responder, e guardamos a mensagem por 12 meses. No "Este artigo ajudou?", guardamos o voto com o endereço de internet cifrado, só para contar um voto por pessoa, por 90 dias.',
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
  // O Modal fica fora da arvore da tela (outra janela no aparelho, portal no
  // <body> na web): sem as variaveis do tema aqui, as classes caem no claro.
  const { vars: varsDoTemaAtual } = useTema();
  return (
    <Modal visible={aba !== null} animationType="slide" onRequestClose={onFechar}>
      {aba && (
        <View
          className="flex-1 bg-vupth-background"
          style={vars(varsDoTemaAtual)}
          testID="termos-no-app"
        >
          <TermosEPrivacidade abaInicial={aba} onBack={onFechar} />
        </View>
      )}
    </Modal>
  );
}
