import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ScreenHeader } from "@components/ScreenHeader";
import { LinhaComInterruptor } from "@components/LinhaComInterruptor";
import { NwButton } from "@components/nw/Button";
import { NwInput } from "@components/nw/Input";
import { buscarHoje, conferirHoje, fechaAmanha, type DiaDeHoje, type Faixa, type PedidoDeHoje } from "@lib/abrirHoje";
import { maskTime } from "@lib/time";

const VAZIA: Faixa = { de: "", ate: "" };

/**
 * Horário de hoje (DEC-476, mockup aprovado em 23/12): funcionamento e refeições só deste dia. Os
 * campos começam vazios; havendo horário guardado, cada um tem o seu "Repetir".
 */
export function HorarioDeHoje({
  onVoltar,
  onAbrir,
  buscar = buscarHoje,
  daLoja = false,
}: {
  onVoltar: () => void;
  /** Rejeita com a mensagem já traduzida. */
  onAbrir: (pedido: PedidoDeHoje) => Promise<void>;
  buscar?: typeof buscarHoje;
  /** O dono define só o funcionamento; as refeições são de cada profissional (DEC-487). */
  daLoja?: boolean;
}) {
  const [guardado, setGuardado] = useState<DiaDeHoje | null>(null);
  const [horario, setHorario] = useState<Faixa>(VAZIA);
  const [almoco, setAlmoco] = useState<Faixa | null>(null);
  const [jantar, setJantar] = useState<Faixa | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    // Sem resposta, só não há o que repetir: ele digita.
    buscar()
      .then((d) => vivo && setGuardado(d))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [buscar]);

  const pedido = { horario, almoco, jantar };
  const { pronto, erro } = conferirHoje(pedido);
  const mexer =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      setRecusa(null);
      set(v);
    };

  const abrir = async () => {
    setRecusa(null);
    setAbrindo(true);
    try {
      await onAbrir(pedido);
    } catch (e) {
      setRecusa(e instanceof Error ? e.message : "Não foi possível abrir hoje.");
    } finally {
      setAbrindo(false);
    }
  };

  const aviso = erro ?? recusa;
  return (
    <View testID="horario-de-hoje" className="flex-1 pb-12 px-4">
      <ScreenHeader title="Horário de hoje" onBack={onVoltar} />
      <Text className="font-heading text-base text-vupth-textPrimary mt-4 mb-2">Funcionamento</Text>
      <Repetir faixa={guardado?.horario} testID="hoje-repetir-horario" onRepetir={mexer(setHorario)} />
      <Campos faixa={horario} rotulos={["Abre", "Fecha"]} testID="hoje-horario" onMudar={mexer(setHorario)} />
      {!daLoja && (
        <>
          <Refeicao nome="Almoço" id="almoco" faixa={almoco} guardada={guardado?.almoco} onMudar={mexer(setAlmoco)} />
          <Refeicao nome="Jantar" id="jantar" faixa={jantar} guardada={guardado?.jantar} onMudar={mexer(setJantar)} />
        </>
      )}
      {!erro && fechaAmanha(horario) && (
        <Text testID="hoje-fecha-amanha" className="font-body text-sm text-vupth-textPrimary mt-2">
          {`Fecha amanhã, às ${horario.ate}.`}
        </Text>
      )}
      {!!aviso && (
        <Text testID="hoje-erro" accessibilityRole="alert" className="font-body text-sm text-vupth-danger mt-4">
          {aviso}
        </Text>
      )}
      <NwButton
        testID="hoje-abrir"
        title={daLoja ? "Definir horário" : "Abrir a loja"}
        variant="vupthPrimary"
        className="mt-6"
        disabled={!pronto}
        isLoading={abrindo}
        onPress={() => void abrir()}
      />
    </View>
  );
}

function Refeicao({
  nome,
  id,
  faixa,
  guardada,
  onMudar,
}: {
  nome: string;
  id: string;
  faixa: Faixa | null;
  guardada?: Faixa | null;
  onMudar: (f: Faixa | null) => void;
}) {
  return (
    <View className="mt-4">
      <LinhaComInterruptor
        rotulo={nome}
        descricao=""
        ligado={!!faixa}
        onMudar={(ligar) => onMudar(ligar ? VAZIA : null)}
        testID={`hoje-${id}`}
      />
      <View className="mt-3">
        <Repetir faixa={guardada} testID={`hoje-repetir-${id}`} onRepetir={onMudar} />
        {faixa && <Campos faixa={faixa} rotulos={["Começa", "Termina"]} testID={`hoje-${id}`} onMudar={onMudar} />}
      </View>
    </View>
  );
}

function Repetir({ faixa, testID, onRepetir }: { faixa?: Faixa | null; testID: string; onRepetir: (f: Faixa) => void }) {
  if (!faixa) return null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => onRepetir(faixa)}
      className="self-start bg-vupth-greenTint rounded-full px-4 py-2.5 mb-3 active:opacity-70"
    >
      <Text className="font-body text-f13 font-semibold text-vupth-onGreenTint">
        {`Repetir ${faixa.de} às ${faixa.ate}`}
      </Text>
    </Pressable>
  );
}

function Campos({
  faixa,
  rotulos,
  testID,
  onMudar,
}: {
  faixa: Faixa;
  rotulos: [string, string];
  testID: string;
  onMudar: (f: Faixa) => void;
}) {
  return (
    <View className="flex-row gap-3">
      {(["de", "ate"] as const).map((lado, i) => (
        <View key={lado} className="flex-1">
          <NwInput
            testID={`${testID}-${lado}`}
            label={rotulos[i]}
            value={faixa[lado]}
            onChangeText={(t) => onMudar({ ...faixa, [lado]: maskTime(t) })}
            placeholder="HH:MM"
            keyboardType="number-pad"
            maxLength={5}
          />
        </View>
      ))}
    </View>
  );
}
