import { useEffect } from "react";
import { AppState } from "react-native";
import { Client, type IMessage } from "@stomp/stompjs";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
import { WS_URL } from "@lib/api";
import { needsRefresh, tokenRecusado } from "@lib/socketAuth";
import { DESTINO_ALERTAS, DESTINO_RECIBO, lerAlerta, corpoDoRecibo, marcarMostrado, type AlertaNoApp } from "@lib/alertasNoApp";
import { avisoDoPush, notificationRoute, carenciaDoFechamento } from "@lib/push";
import { avisar, confirmar } from "@lib/confirmar";
import { mensagemComPerfil } from "@lib/perfilAtual";
import { useAuthStore } from "@store/auth.store";
import { useUiStore } from "@store/ui.store";
import { useEstablishmentStore } from "@store/establishment.store";

/** Mostra o aviso como o toque no push faria: o "quer fechar?" ou o modal com "Ver". */
export async function mostrarAlerta(alerta: AlertaNoApp): Promise<void> {
  const carencia = carenciaDoFechamento(alerta.data);
  if (alerta.data?.type === "CLOSING_PROMPT") {
    useUiStore.getState().showClosingPrompt(carencia);
    return;
  }
  const aviso = avisoDoPush(alerta);
  if (!aviso) return;
  const rota = notificationRoute(alerta.data, useEstablishmentStore.getState().establishment?.id);
  if (!rota) {
    await avisar({ titulo: aviso.titulo, mensagem: aviso.mensagem });
    return;
  }
  const ver = await confirmar({
    titulo: aviso.titulo,
    mensagem: mensagemComPerfil(aviso.mensagem, rota, useAuthStore.getState().user?.roles),
    confirmar: "Ver",
    cancelar: "OK",
  });
  if (ver) router.push(rota as any);
}

/**
 * modal-antes-de-push (DEC-305): assina /user/queue/alerts so com o app aberto
 * e logado; no fundo, desconecta (o aviso volta a sair por push).
 */
export function useAlertasNoApp() {
  const logado = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!logado) return;
    let client: Client | null = null;
    let renovarNaProxima = false;

    const ligar = () => {
      if (client) return;
      const c = new Client({
        webSocketFactory: () => new WebSocket(WS_URL),
        reconnectDelay: 5000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        // o mesmo cuidado do useQueueSocket: token fresco a cada tentativa
        beforeConnect: async () => {
          let token = await SecureStore.getItemAsync("vupth_access_token");
          if (renovarNaProxima || needsRefresh(token)) {
            renovarNaProxima = false;
            try {
              await useAuthStore.getState().refreshToken();
              token = await SecureStore.getItemAsync("vupth_access_token");
            } catch {
              // segue com o token atual
            }
          }
          c.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
        },
        forceBinaryWSFrames: true,
        appendMissingNULLonIncoming: true,
        onConnect: () => {
          c.subscribe(DESTINO_ALERTAS, (message: IMessage) => {
            const alerta = lerAlerta(message.body);
            if (!alerta) return;
            marcarMostrado(alerta.data);
            try {
              c.publish({ destination: DESTINO_RECIBO, body: corpoDoRecibo(alerta.id) });
            } catch {
              // sem recibo, o servidor manda o push: o aviso nao se perde
            }
            mostrarAlerta(alerta).catch(() => {});
          });
        },
        onStompError: (frame) => {
          if (tokenRecusado(frame.headers?.message)) renovarNaProxima = true;
        },
      });
      client = c;
      c.activate();
    };

    const desligar = () => {
      client?.deactivate();
      client = null;
    };

    if (AppState.currentState === "active") ligar();
    const sub = AppState.addEventListener("change", (estado) => (estado === "active" ? ligar() : desligar()));
    return () => {
      sub.remove();
      desligar();
    };
  }, [logado]);
}
