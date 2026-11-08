import { useState } from "react";
import { Text } from "react-native";
import { NwButton } from "@components/nw/Button";
import { NwInput } from "@components/nw/Input";
import { ModalBase } from "@components/ModalBase";
import { avisar } from "@lib/confirmar";
import { enviarFeedback, FEEDBACK_MAX } from "@lib/feedbackPorEmail";

// feedback-no-app (PAR-8, DEC-167): em Perfil, caixa de texto e enviar, sem sair do app;
// confirma com "Obrigado". Só logado (o Perfil já é).
// feedback-caixa-maior (Andre, 07/11): caixa de umas 7 linhas, que cresce ao digitar; o contador
// so aparece perto do teto do Backend.
// cancelar-cortado-no-feedback (Andre, 08/11): com 168 e crescendo sem teto, o Cancelar saia
// pela borda de baixo do modal (no Android o teclado encolhe a janela, nao a altura do modal).
// Agora umas 5 linhas e teto de 6: passou disso, o texto rola dentro da caixa.
const CAIXA_GRANDE = { minHeight: 112, maxHeight: 136, paddingVertical: 12, textAlignVertical: "top" } as const;
const AVISO_DO_TETO = 100;

export function EnviarFeedback({ visivel, onFechar }: { visivel: boolean; onFechar: () => void }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  const fechar = () => {
    setTexto("");
    onFechar();
  };

  const enviar = async () => {
    if (enviando) return;
    setEnviando(true);
    const r = await enviarFeedback(texto);
    setEnviando(false);
    if (r.ok) {
      fechar();
      await avisar({ titulo: "Obrigado", mensagem: "Recebemos o seu feedback." });
    } else {
      await avisar({ titulo: "Não enviou", mensagem: r.mensagem });
    }
  };

  return (
    <ModalBase
      visible={visivel}
      aoFechar={fechar}
      titulo="Queremos ouvir você"
      rodape={
        <>
          <NwButton
            title="Enviar"
            onPress={enviar}
            isLoading={enviando}
            disabled={!texto.trim()}
            testID="feedback-enviar"
          />
          <NwButton title="Cancelar" variant="vupthSecondary" onPress={fechar} disabled={enviando} testID="feedback-cancelar" />
        </>
      }
    >
      <NwInput
        label="O que você acha do app?"
        placeholder="Conte o que você pensa, o que faltou ou o que poderia ser melhor. Pode escrever à vontade."
        value={texto}
        onChangeText={setTexto}
        multiline
        maxLength={FEEDBACK_MAX}
        autoCapitalize="sentences"
        style={CAIXA_GRANDE}
        testID="feedback-texto"
      />
      {texto.length >= FEEDBACK_MAX - AVISO_DO_TETO && (
        <Text testID="feedback-contador" className="font-body text-xs text-vupth-textSecondary text-right">
          {`${texto.length}/${FEEDBACK_MAX}`}
        </Text>
      )}
    </ModalBase>
  );
}
