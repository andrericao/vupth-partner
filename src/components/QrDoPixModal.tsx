import { Text, View } from "react-native";
import { ModalBase } from "@components/ModalBase";
import { QrPretoNoBranco } from "@components/QrDoLink";
import { NwButton } from "@components/nw/Button";
import { formatarReais } from "@lib/dinheiro";
import type { PixDoAtendimento } from "@lib/qrDoPix";

type Props = {
  pix: PixDoAtendimento;
  /** true = "Recebi"; false = fechou sem responder: conta como recebido (DEC-531). */
  aoTerminar: (recebeu: boolean) => void;
};

/** qr-do-pix-no-profissional (DEC-525): o cliente sem app paga pelo QR no celular do profissional. */
export function QrDoPixModal({ pix, aoTerminar }: Props) {
  return (
    <ModalBase
      visible
      aoFechar={() => aoTerminar(false)}
      titulo={pix.cliente ? `Pix de ${pix.cliente}` : "Pix do atendimento"}
      testID="qr-do-pix"
      rodape={
        <View className="gap-3">
          <NwButton title="Recebi" testID="qr-do-pix-recebi" onPress={() => aoTerminar(true)} />
          <NwButton title="Fechar" variant="vupthGhost" testID="qr-do-pix-fechar" onPress={() => aoTerminar(false)} />
        </View>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">Mostre o QR code para o cliente pagar.</Text>
      <Text className="font-mono text-2xl text-vupth-textPrimary text-center">{formatarReais(pix.valor)}</Text>
      <View className="items-center">
        <QrPretoNoBranco valor={pix.codigo} tamanho={200} comV testID="qr-do-pix-codigo" />
      </View>
      {pix.chave && (
        <View className="bg-vupth-surface rounded-card p-4">
          <Text className="font-body text-xs text-vupth-textSecondary">
            {pix.tipoDaChave ? `Chave Pix · ${pix.tipoDaChave}` : "Chave Pix"}
          </Text>
          <Text selectable testID="qr-do-pix-chave" className="font-heading text-base text-vupth-textPrimary">
            {pix.chave}
          </Text>
          {pix.titular && (
            <Text className="font-body text-xs text-vupth-textSecondary">Em nome de {pix.titular}</Text>
          )}
        </View>
      )}
    </ModalBase>
  );
}
