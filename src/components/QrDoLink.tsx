import { useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { QrCode } from "lucide-react-native";
import QRCode from "react-native-qrcode-svg";
import Svg, { Path } from "react-native-svg";
import { NwButton } from "@components/nw/Button";
import { VDaMarca } from "@components/VDaMarca";
import { useTema } from "@hooks/useTema";
import { desenhoDoQrComV } from "@lib/qrComV";

// tema-fixo: o leitor de QR precisa de preto sobre branco nos dois temas
const [QR_TRACO, QR_FUNDO] = ["#000000", "#FFFFFF"];

/** A largura do V, em parte do lado do QR (a do mockup, DEC-537). */
export const LARGURA_DO_V = 0.21;

type PropsDoQr = { valor: string; tamanho: number; comV?: boolean; testID?: string };

/** O QR sempre preto no branco, com a margem que o leitor precisa. */
export function QrPretoNoBranco({ valor, tamanho, comV = false, testID }: PropsDoQr) {
  return (
    <View
      testID={testID}
      style={{ backgroundColor: QR_FUNDO, padding: 16, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
    >
      {comV ? (
        <QrComV valor={valor} tamanho={tamanho} testID={testID} />
      ) : (
        <QRCode value={valor} size={tamanho} color={QR_TRACO} backgroundColor={QR_FUNDO} ecl="M" />
      )}
    </View>
  );
}

function QrComV({ valor, tamanho, testID }: PropsDoQr) {
  const { lado, desenho, cabeV } = useMemo(() => desenhoDoQrComV(valor), [valor]);
  return (
    <>
      <Svg testID={testID && `${testID}-modulos`} width={tamanho} height={tamanho} viewBox={`0 0 ${lado} ${lado}`}>
        <Path d={desenho} fill={QR_TRACO} />
      </Svg>
      {cabeV && (
        <View style={{ position: "absolute" }}>
          <VDaMarca largura={tamanho * LARGURA_DO_V} testID={testID && `${testID}-v`} />
        </View>
      )}
    </>
  );
}

type Props = {
  /** O link de divulgacao (da loja ou do perfil), o mesmo do compartilhar. */
  link: string;
  /** O que o QR leva: "da loja" ou "do perfil", para o titulo e a acessibilidade. */
  alvo: string;
  testID?: string;
};

// qr-da-loja-e-do-perfil (Andre, 22/10): o profissional ou o dono gera o QR Code
// do link de divulgacao para mostrar no celular ou imprimir (print da tela).
// Branco com modulos pretos nos dois temas: leitor de QR precisa do contraste
// cheio, nao do tema do app.
export function QrDoLink({ link, alvo, testID = "qr-do-link" }: Props) {
  const { cores, veu } = useTema();
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setAberto(true)}
        accessibilityRole="button"
        accessibilityLabel={`QR Code ${alvo}`}
        testID={`${testID}-abrir`}
        hitSlop={8}
        className="self-center w-12 h-12 rounded-full border-2 border-vupth-textPrimary items-center justify-center active:bg-vupth-greenTint"
      >
        <QrCode size={20} color={cores.textPrimary} />
      </Pressable>

      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <View className="flex-1 justify-center px-6" style={{ backgroundColor: veu }}>
          <View className="bg-vupth-painel rounded-card p-6 gap-4 items-center">
            <Text className="font-heading text-lg text-vupth-textPrimary">QR Code {alvo}</Text>
            <QrPretoNoBranco valor={link} tamanho={220} testID={`${testID}-codigo`} />
            <Text className="font-body text-xs text-vupth-textSecondary text-center">
              Mostre na tela ou tire um print para imprimir.
            </Text>
            <NwButton title="Fechar" variant="vupthSecondary" onPress={() => setAberto(false)} testID={`${testID}-fechar`} />
          </View>
        </View>
      </Modal>
    </>
  );
}
