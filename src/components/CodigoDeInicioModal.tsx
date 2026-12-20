import { useState } from "react";
import { Text, View } from "react-native";
import { ModalBase } from "@components/ModalBase";
import { NwButton } from "@components/nw/Button";
import { NwInput } from "@components/nw/Input";
import {
  codigoValido,
  lerErroDoInicio,
  motivoValido,
  soDigitos,
  type CorpoDoInicio,
} from "@lib/codigoDeInicio";

type Props = {
  cliente: string;
  /** Faz o PATCH /start; erro sobe para o modal mostrar. */
  iniciar: (corpo: CorpoDoInicio) => Promise<void>;
  /** true = iniciou; false = fechou sem iniciar. */
  aoTerminar: (iniciou: boolean) => void;
};

/** codigo-de-inicio (DEC-303): pede o codigo do cliente antes de iniciar. */
export function CodigoDeInicioModal({ cliente, iniciar, aoTerminar }: Props) {
  const [codigo, setCodigo] = useState("");
  const [semCodigo, setSemCodigo] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [travado, setTravado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const tentar = async (corpo: CorpoDoInicio) => {
    setOcupado(true);
    setErro("");
    try {
      await iniciar(corpo);
      aoTerminar(true);
    } catch (e) {
      const lido = lerErroDoInicio(e);
      setErro(lido.mensagem);
      if (lido.travado) {
        setTravado(true);
        setSemCodigo(true);
      }
    } finally {
      setOcupado(false);
    }
  };

  const pedindoMotivo = semCodigo || travado;

  const rodape = pedindoMotivo ? (
    <View>
      <NwButton
        title="Iniciar sem código"
        testID="codigo-de-inicio-sem-codigo-confirmar"
        disabled={!motivoValido(motivo) || ocupado}
        isLoading={ocupado}
        onPress={() => tentar({ without_code_reason: motivo.trim() })}
      />
      {!travado && (
        <NwButton
          title="Voltar ao código"
          variant="vupthGhost"
          testID="codigo-de-inicio-voltar"
          onPress={() => {
            setSemCodigo(false);
            setErro("");
          }}
        />
      )}
    </View>
  ) : (
    <View>
      <NwButton
        title="Iniciar"
        testID="codigo-de-inicio-iniciar"
        disabled={!codigoValido(codigo) || ocupado}
        isLoading={ocupado}
        onPress={() => tentar({ code: codigo })}
      />
      <NwButton
        title="Cliente sem app"
        variant="vupthOutline"
        testID="codigo-de-inicio-sem-app"
        disabled={ocupado}
        onPress={() => tentar(undefined)}
      />
      <NwButton
        title="Iniciar sem código"
        variant="vupthGhost"
        testID="codigo-de-inicio-sem-codigo"
        disabled={ocupado}
        onPress={() => {
          setSemCodigo(true);
          setErro("");
        }}
      />
    </View>
  );

  return (
    <ModalBase
      visible
      aoFechar={() => aoTerminar(false)}
      titulo={pedindoMotivo ? "Iniciar sem código" : "Código de atendimento"}
      testID="codigo-de-inicio"
      rodape={rodape}
    >
      {pedindoMotivo ? (
        <View>
          <Text className="font-body text-vupth-textSecondary mb-3">
            {`${cliente} será avisado e pode contestar. Cupom, bonificação e prêmio só valem se ele confirmar.`}
          </Text>
          <NwInput
            label="Motivo"
            placeholder="Ex.: cliente sem bateria"
            value={motivo}
            onChangeText={setMotivo}
            autoCapitalize="sentences"
            testID="codigo-de-inicio-motivo"
            error={erro}
          />
        </View>
      ) : (
        <View>
          <Text className="font-body text-vupth-textSecondary mb-3">
            {`Peça a ${cliente} o código de atendimento que aparece no app.`}
          </Text>
          <NwInput
            label="Código"
            placeholder="000"
            value={codigo}
            onChangeText={(t) => setCodigo(soDigitos(t))}
            keyboardType="number-pad"
            maxLength={3}
            autoFocus
            testID="codigo-de-inicio-campo"
            error={erro}
          />
        </View>
      )}
    </ModalBase>
  );
}
