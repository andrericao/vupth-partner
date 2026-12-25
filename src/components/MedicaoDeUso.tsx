import { useEffect, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { LinhaComInterruptor } from "@components/LinhaComInterruptor";
import { ligarMedicao, medicaoDisponivel, medicaoLigadaPelaPessoa } from "@lib/medicao";

// posthog-no-app (DEC-493): a medicao vem ligada, e a pessoa a desliga aqui. Com a chave
// geral desligada nada e medido, e o botao nao aparece.
export function MedicaoDeUso() {
  return medicaoDisponivel() ? <Botao /> : null;
}

function Botao() {
  const focado = useIsFocused();
  const [ligada, setLigada] = useState<boolean | null>(null);
  const [guardou, setGuardou] = useState(true);

  // Quem e dono e profissional tem o botao nas duas areas: ao voltar, le de novo.
  useEffect(() => {
    if (!focado) return;
    let vivo = true;
    void medicaoLigadaPelaPessoa().then((v) => vivo && setLigada(v));
    return () => {
      vivo = false;
    };
  }, [focado]);

  // Sem saber a escolha ainda, nao mostra um valor que pode estar errado.
  if (ligada === null) return null;

  const mudar = async (valor: boolean) => {
    setLigada(valor);
    setGuardou(await ligarMedicao(valor));
  };

  return (
    <LinhaComInterruptor
      testID="medicao-de-uso"
      rotulo="Medição de uso"
      descricao={
        guardou
          ? "Mostra ao VUPTH onde o app atrapalha. Sem o seu nome nem o que você digita."
          : "Não foi possível guardar: a escolha vale até você fechar o app."
      }
      ligado={ligada}
      onMudar={mudar}
    />
  );
}
