import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Check } from "lucide-react-native";
import { ModalBase } from "@components/ModalBase";
import { NwButton } from "@components/nw/Button";
import { useTema } from "@hooks/useTema";
import { buscarAgendaAberta } from "@lib/agendaAberta";
import { agoraNaLoja } from "@lib/fusoDaLoja";

// confirmacao-ao-abrir (DEC-582): abrir a loja libera a agenda de hoje (DEC-577). Antes de sair de "Fora",
// o app explica e pergunta. Dia que ele ja liberou, ou "Nao ver mais": comeca sem perguntar.
const OCULTO = "confirmar_abertura_oculto";
const ESPERA_MS = 3000;

async function escondida(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(OCULTO)) === "1";
  } catch {
    return false;
  }
}

async function esconder(): Promise<void> {
  try {
    await SecureStore.setItemAsync(OCULTO, "1");
  } catch {
    // Sem guardar, so volta a perguntar da proxima vez.
  }
}

/** Hoje ja esta liberado? Sem resposta (rede, demora) vale `true`: sem saber, nao anuncia. */
async function hojeJaLiberado(fuso: string | null | undefined): Promise<boolean> {
  const hoje = agoraNaLoja(fuso).dia;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const demorou = new Promise<true>((ok) => {
    relogio = setTimeout(() => ok(true), ESPERA_MS);
  });
  const lido = buscarAgendaAberta(hoje, hoje).then(
    (dias) => dias.find((d) => d.date === hoje)?.agendaReleased ?? true,
    () => true
  );
  return Promise.race([lido, demorou]).finally(() => clearTimeout(relogio));
}

export const textoDaAbertura = (lojaAberta: boolean) => ({
  titulo: lojaAberta ? "Começar a trabalhar" : "Abrir a loja",
  mensagem: `${lojaAberta ? "Ao começar" : "Ao abrir a loja"}, a agenda de hoje ficará liberada para os clientes. Deseja continuar?`,
});

/** `seguir`: nada a perguntar; `confirmou`: leu e continuou; `parar`: "Agora não", e ele fica Fora. */
export type RespostaDaAbertura = "seguir" | "confirmou" | "parar";

export function useConfirmarAbertura() {
  const { cores } = useTema();
  const responder = useRef<((r: RespostaDaAbertura) => void) | null>(null);
  const [lojaAberta, setLojaAberta] = useState<boolean | null>(null);
  const [naoVerMais, setNaoVerMais] = useState(false);

  const perguntar = useCallback(
    async (abertaAgora: boolean, fuso: string | null | undefined): Promise<RespostaDaAbertura> => {
      if (await escondida()) return "seguir";
      if (await hojeJaLiberado(fuso)) return "seguir";
      setNaoVerMais(false);
      setLojaAberta(abertaAgora);
      return new Promise((ok) => {
        responder.current = ok;
      });
    },
    []
  );

  const fechar = (resposta: RespostaDaAbertura) => {
    if (resposta === "confirmou" && naoVerMais) void esconder();
    setLojaAberta(null);
    responder.current?.(resposta);
    responder.current = null;
  };

  const { titulo, mensagem } = textoDaAbertura(!!lojaAberta);
  const modal = (
    <ModalBase
      visible={lojaAberta !== null}
      aoFechar={() => fechar("parar")}
      titulo={titulo}
      testID="confirmar-abertura"
      rodape={
        <>
          <NwButton title="Continuar" testID="abertura-continuar" onPress={() => fechar("confirmou")} />
          <NwButton title="Agora não" testID="abertura-agora-nao" variant="vupthGhost" onPress={() => fechar("parar")} />
        </>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">{mensagem}</Text>
      <Pressable
        testID="abertura-nao-ver-mais"
        onPress={() => setNaoVerMais((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: naoVerMais }}
        accessibilityLabel="Não ver mais"
        className="flex-row items-center gap-2 min-h-12 self-start"
      >
        <View
          className={`w-6 h-6 rounded-md items-center justify-center border ${
            naoVerMais ? "bg-vupth-green border-vupth-green" : "border-vupth-textSecondary"
          }`}
        >
          {naoVerMais && <Check size={16} color={cores.onGreen} />}
        </View>
        <Text className="font-body text-sm text-vupth-textPrimary">Não ver mais</Text>
      </Pressable>
    </ModalBase>
  );
  return { perguntar, modal };
}
