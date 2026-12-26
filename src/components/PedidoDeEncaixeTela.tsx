import { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { InfoDoFuso } from "@components/InfoDoFuso";
import { NwButton } from "@components/nw/Button";
import { NwInput } from "@components/nw/Input";
import { ModalBase } from "@components/ModalBase";
import { getApiErrorMessage } from "@lib/api";
import { confirmar } from "@lib/confirmar";
import { faixaComFuso, horaComFuso } from "@lib/fusoDaLoja";
import { formatCurrency } from "@utils/summaryCalculations";
import {
  aceitarEncaixe,
  apoioDoEncaixe,
  atalhosDaContraproposta,
  contraporEncaixe,
  divisaoDoAdicional,
  lerValor,
  recusarEncaixe,
  servicoComDuracao,
  type ApoioDoEncaixe,
  type PedidoDeEncaixe,
} from "@lib/fitIn";

// encaixe-tela-do-profissional (PAR-8, DEC-190, mockup aprovado em 14/11): o pedido com o apoio
// a decisao (tela 2) e a contraproposta (tela 3). Os numeros do efeito na fila vem do Backend
// (GET .../support): o app nao calcula. Sigilo (DEC-141): so o cliente e o profissional veem.

type Acoes = {
  aceitar?: typeof aceitarEncaixe;
  recusar?: typeof recusarEncaixe;
  contrapor?: typeof contraporEncaixe;
  apoio?: typeof apoioDoEncaixe;
  confirmarImpl?: typeof confirmar;
};

function Divisao({ valor, pedido }: { valor: number; pedido: PedidoDeEncaixe }) {
  const { voce, app } = divisaoDoAdicional(valor, pedido);
  return (
    <View className="flex-row gap-2">
      <View className="flex-1 bg-vupth-background rounded-lg px-3 py-2">
        <Text className="font-body text-f11 text-vupth-textSecondary">Você recebe</Text>
        <Text testID="encaixe-voce-recebe" className="font-display text-base text-vupth-textPrimary">
          {formatCurrency(voce)}
        </Text>
      </View>
      <View className="flex-1 bg-vupth-background rounded-lg px-3 py-2">
        <Text className="font-body text-f11 text-vupth-textSecondary">Taxa do app</Text>
        <Text testID="encaixe-taxa-do-app" className="font-display text-base text-vupth-textPrimary">
          {formatCurrency(app)}
        </Text>
      </View>
    </View>
  );
}

function EfeitoNaFila({ apoio, fuso }: { apoio: ApoioDoEncaixe; fuso?: string | null }) {
  const n = apoio.aheadNow + apoio.behindNow;
  const fim = horaComFuso(apoio.estimatedFinish, fuso);
  const antes = horaComFuso(apoio.finishBefore, fuso);
  const deAte = (de?: string | null, ate?: string | null) => faixaComFuso(de, ate, fuso, { entre: " → " });
  const afetado = apoio.mostAffected ? deAte(apoio.mostAffected.before, apoio.mostAffected.after) : null;
  return (
    <View testID="encaixe-apoio" className="bg-vupth-surface rounded-card p-4 gap-2">
      <Text className="font-body text-f11 font-bold tracking-wider text-vupth-textSecondary">EFEITO NA FILA</Text>
      <Text testID="encaixe-absorvem" className="font-heading text-sm text-vupth-textPrimary">
        {n === 1 ? "1 cliente absorve" : `${n} clientes absorvem`}
      </Text>
      <Text className="font-body text-xs text-vupth-textSecondary">
        {apoio.absorbedUnnoticed
          ? "sem perceber: ninguém recebe aviso"
          : `${apoio.sliceMinutesPerClient} min a mais para cada um, sem aviso a eles`}
      </Text>
      {fim ? (
        <Text testID="encaixe-voce-termina" className="font-body text-xs text-vupth-textSecondary">
          {antes && antes !== fim ? `Você termina: ${deAte(apoio.finishBefore, apoio.estimatedFinish)}` : `Você termina às ${fim}`}
        </Text>
      ) : null}
      {afetado ? (
        <Text testID="encaixe-mais-afetado" className="font-body text-xs text-vupth-textSecondary">
          {`Mais afetado: ${apoio.mostAffected?.name ?? "o próximo cliente"} ${afetado}`}
        </Text>
      ) : null}
      {apoio.passesClosing ? (
        <View testID="encaixe-passa-do-fechamento" className="bg-vupth-warning rounded-lg p-3 mt-1">
          <Text className="font-body text-xs text-vupth-onAccentPeach">
            {`Passa do fechamento${apoio.closesAt ? ` (${apoio.closesAt.slice(0, 5)})` : ""}${
              fim ? `: você terminaria às ${fim}` : ""
            }.`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A contraproposta (tela 3): atalhos de + R$ 5 e + R$ 10 sobre o pedido; o campo aceita qualquer valor. */
export function ModalDeContraproposta({
  pedido,
  visivel,
  enviando,
  erro,
  aoEnviar,
  aoFechar,
}: {
  pedido: PedidoDeEncaixe;
  visivel: boolean;
  enviando: boolean;
  erro: string | null;
  aoEnviar: (valor: number) => void;
  aoFechar: () => void;
}) {
  const [texto, setTexto] = useState(() => String(atalhosDaContraproposta(pedido)[1]).replace(".", ","));
  const valor = lerValor(texto);
  return (
    <ModalBase
      visible={visivel}
      aoFechar={aoFechar}
      titulo="Contrapropor"
      testID="encaixe-modal-contrapor"
      rodape={
        <>
          <NwButton
            title="Enviar contraproposta"
            testID="encaixe-enviar-valor"
            isLoading={enviando}
            disabled={valor == null}
            onPress={() => valor != null && aoEnviar(valor)}
          />
          <NwButton title="Cancelar" variant="secondaryPainel" onPress={aoFechar} disabled={enviando} />
        </>
      }
    >
      <Text className="font-body text-sm text-vupth-textSecondary">
        {`O cliente ofereceu ${formatCurrency(pedido.currentExtra)}. Quanto você quer?`}
      </Text>
      <NwInput
        label="Valor (R$)"
        value={texto}
        onChangeText={setTexto}
        keyboardType="decimal-pad"
        autoCapitalize="none"
        testID="encaixe-contraproposta"
        error={texto !== "" && valor == null ? "Digite um valor maior que zero." : undefined}
      />
      <View className="flex-row gap-2">
        {atalhosDaContraproposta(pedido).map((v) => (
          <Pressable
            key={v}
            testID={`encaixe-atalho-${v}`}
            onPress={() => setTexto(String(v).replace(".", ","))}
            accessibilityRole="button"
            className="flex-1 items-center py-2 rounded-full bg-vupth-surface active:opacity-70"
          >
            <Text className="font-heading text-xs text-vupth-textPrimary">{formatCurrency(v)}</Text>
          </Pressable>
        ))}
      </View>
      {valor != null ? <Divisao valor={valor} pedido={pedido} /> : null}
      {erro ? (
        <Text testID="encaixe-contrapor-erro" className="font-body text-xs text-vupth-danger">
          {erro}
        </Text>
      ) : null}
    </ModalBase>
  );
}

/** O pedido (tela 2). `aoResponder` recebe o pedido como ficou (aceito, recusado ou contraposto). */
export function PedidoDeEncaixeTela({
  pedido,
  aoResponder,
  antesDeAceitar,
  aceitar = aceitarEncaixe,
  recusar = recusarEncaixe,
  contrapor = contraporEncaixe,
  apoio = apoioDoEncaixe,
  confirmarImpl = confirmar,
  fuso,
}: {
  pedido: PedidoDeEncaixe;
  aoResponder: (p: PedidoDeEncaixe) => void;
  /** Falso = ele desistiu na confirmacao de abrir a loja (DEC-587). */
  antesDeAceitar?: () => Promise<boolean>;
  fuso?: string | null;
} & Acoes) {
  const [ajuda, setAjuda] = useState<ApoioDoEncaixe | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [contrapondo, setContrapondo] = useState(false);

  useEffect(() => {
    let vivo = true;
    apoio(pedido.id)
      .then((a) => vivo && setAjuda(a))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [apoio, pedido.id]);

  const rodar = async (acao: () => Promise<PedidoDeEncaixe>) => {
    setOcupado(true);
    setErro(null);
    try {
      aoResponder(await acao());
      setContrapondo(false);
    } catch (e) {
      setErro(getApiErrorMessage(e, "Não foi possível responder o encaixe."));
    } finally {
      setOcupado(false);
    }
  };

  const aceitarComCuidado = async () => {
    // mockup tela 2: passando do fechamento, o Aceitar pede confirmacao
    if (ajuda?.passesClosing) {
      const ok = await confirmarImpl({
        titulo: "Passa do fechamento",
        mensagem: "Com este encaixe você termina depois do horário de fechar. Aceitar mesmo assim?",
        confirmar: "Aceitar",
      });
      if (!ok) return;
    }
    if (antesDeAceitar && !(await antesDeAceitar())) return;
    await rodar(() => aceitar(pedido.id));
  };

  const hora = horaComFuso(pedido.desiredTime, fuso);
  const quem = pedido.clientName ?? "Um cliente";
  const servico = servicoComDuracao(pedido);
  const frente =
    pedido.aheadCount === 0 ? "como o próximo" : `com ${pedido.aheadCount} na frente`;

  return (
    <View testID={`encaixe-pedido-${pedido.id}`} className="gap-4">
      <View className="bg-vupth-surface rounded-card p-4 gap-3">
        <View className="flex-row items-start justify-between gap-3">
          <Text className="flex-1 font-heading text-base text-vupth-textPrimary">
            {servico ? `${quem} · ${servico}` : quem}
          </Text>
          <Text testID="encaixe-adicional" className="font-display text-base text-vupth-textPrimary">
            {`+ ${formatCurrency(pedido.currentExtra)}`}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Text testID="encaixe-quando" className="font-body text-sm text-vupth-textSecondary shrink">
            {hora ? `quer chegar às ${hora}, ${frente}` : `quer um encaixe, ${frente}`}
          </Text>
          {hora ? <InfoDoFuso instante={pedido.desiredTime} fuso={fuso} /> : null}
        </View>
        <Divisao valor={pedido.currentExtra} pedido={pedido} />
      </View>

      {ajuda ? <EfeitoNaFila apoio={ajuda} /> : null}

      {erro ? (
        <Text testID="encaixe-erro" className="font-body text-sm text-vupth-danger">
          {erro}
        </Text>
      ) : null}

      <View className="gap-2">
        <NwButton title="Aceitar" testID="encaixe-aceitar" disabled={ocupado} onPress={aceitarComCuidado} />
        <NwButton
          title="Contrapropor"
          variant="secondary"
          testID="encaixe-contrapor"
          disabled={ocupado}
          onPress={() => {
            setErro(null);
            setContrapondo(true);
          }}
        />
        <NwButton
          title="Recusar"
          variant="outlineDanger"
          testID="encaixe-recusar"
          disabled={ocupado}
          onPress={() => rodar(() => recusar(pedido.id))}
        />
      </View>

      <ModalDeContraproposta
        pedido={pedido}
        visivel={contrapondo}
        enviando={ocupado}
        erro={contrapondo ? erro : null}
        aoEnviar={(v) => rodar(() => contrapor(pedido.id, v))}
        aoFechar={() => setContrapondo(false)}
      />
    </View>
  );
}
