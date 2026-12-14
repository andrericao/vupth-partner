import { useEffect, useState } from "react";
import { AppState, BackHandler, Modal, Text, View } from "react-native";
import { vars } from "nativewind";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTema } from "@hooks/useTema";
import { useAuthStore } from "@store/auth.store";
import { NwButton } from "@components/nw/Button";
import { TermosEPrivacidade } from "@components/TermosEPrivacidade";
import { getApiErrorMessage } from "@lib/api";
import { avisoDoCpfDoDia } from "@lib/cienteDoCpf";
import {
  buscarLeitura,
  registrarLeitura,
  precisaLer,
  ehVersaoVelha,
  CHAVE_LEITURA,
  VERSAO_DOS_TERMOS,
} from "@lib/leituraDosTermos";

type Deps = {
  sair?: () => void;
  avisoDoCpf?: () => Promise<unknown>;
};

// leitura-obrigatoria-na-virada (PAR-19, DEC-323/324/325): versao nova dos termos (a do
// gateway e a primeira) e a tela dos Termos e da Privacidade cobre o app ate o "Li", na
// primeira abertura. Sem saida: nao ha X nem voltar na tela; o Voltar do Android fecha o
// app (o "voltar" da DEC-323). Vale para o dono e para o profissional, por isso mora na
// raiz, fora das rotas de cada area. Depois do "Li" (ou sem nada a ler), sem CPF: o aviso
// do CPF na primeira abertura de cada dia (avisoDoCpfDoDia).
export function PortaoDosTermos({ sair = () => BackHandler.exitApp(), avisoDoCpf = avisoDoCpfDoDia }: Deps = {}) {
  const logado = useAuthStore((s) => s.isAuthenticated);
  const qc = useQueryClient();
  const { vars: varsDoTema } = useTema();
  const [registrando, setRegistrando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { data: leitura, isSuccess, isError, refetch } = useQuery({
    queryKey: CHAVE_LEITURA,
    queryFn: buscarLeitura,
    enabled: logado,
    staleTime: 5 * 60_000,
  });

  const visivel = logado && precisaLer(leitura);
  // A leitura respondeu (ou falhou: nao trava) e nao ha nada a ler: vez do aviso do CPF.
  const livre = logado && (isSuccess || isError) && !visivel;

  useEffect(() => {
    if (livre) avisoDoCpf().catch(() => undefined);
  }, [livre, avisoDoCpf]);

  // Voltou ao app (outro dia, ou termos novos): pergunta de novo.
  useEffect(() => {
    if (!logado) return;
    const sub = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") return;
      refetch();
      if (livre) avisoDoCpf().catch(() => undefined);
    });
    return () => sub.remove();
  }, [logado, livre, refetch, avisoDoCpf]);

  async function concordar() {
    if (registrando) return;
    setRegistrando(true);
    setErro(null);
    try {
      await registrarLeitura(VERSAO_DOS_TERMOS);
      await qc.invalidateQueries({ queryKey: CHAVE_LEITURA });
    } catch (e) {
      setErro(
        ehVersaoVelha(e)
          ? "Há uma versão mais nova dos termos. Feche e abra o app para atualizar."
          : getApiErrorMessage(e, "Não foi possível registrar a leitura. Tente de novo.")
      );
    } finally {
      setRegistrando(false);
    }
  }

  // botao-li-acima-da-barra (André, 13/12): no Android a tela vai ate a borda e o "Li" ficava
  // por baixo da barra de navegacao. O rodape respeita a area segura, como o StatusPill.
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={sair}>
      {visivel && (
        <View className="flex-1 bg-vupth-background" style={vars(varsDoTema)} testID="portao-dos-termos">
          <View className="flex-1">
            <TermosEPrivacidade />
          </View>
          <View
            testID="portao-dos-termos-rodape"
            className="px-4 pt-3 gap-2 border-t border-vupth-border"
            style={{ paddingBottom: insets.bottom + 24 }}
          >
            <Text testID="portao-dos-termos-motivo" className="font-body text-sm text-vupth-textSecondary">
              Os Termos de Uso e a Privacidade mudaram. Leia para continuar usando o app.
            </Text>
            {erro && (
              <Text testID="portao-dos-termos-erro" className="font-body text-sm text-vupth-danger">
                {erro}
              </Text>
            )}
            <NwButton title="Concordar" onPress={concordar} isLoading={registrando} disabled={registrando} testID="portao-dos-termos-li" />
          </View>
        </View>
      )}
    </Modal>
  );
}
