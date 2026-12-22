import { useState, type Ref } from "react";
import { View, Text, Switch, Pressable, type TextInput } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";

import { NwInput } from "@components/nw/Input";
import { NwButton } from "@components/nw/Button";
import { maskTime } from "@lib/time";
import { maskDate } from "@lib/masks";
import {
  nomeDoDia,
  erroDoDia,
  emBranco,
  malDigitado,
  descreverHorario,
  dataBrParaIso,
  isoParaBr,
  type DiaSemanal,
  type Excecao,
  type HorarioDoDia,
} from "@lib/horarioSemanal";
import { useTema } from "@hooks/useTema";

// Pecas da tela de horario por dia (S27). Sem desenho do Design ainda: segue os
// componentes que o app ja usa (NwInput, NwButton, o Switch do "aceitando
// novos"). A tela em si mora em app/(owner)/(tabs)/establishment-hours.tsx.

const DICA_HHMM = "Use HH:MM, ex.: 08:00";

/**
 * Mensagem de HH:MM so quando o horario foi digitado errado (DEC-280): completo
 * e invalido ("25:00"), ou incompleto depois de tentar salvar ("8").
 */
function dicaDoCampo(v: string, tentou: boolean): string {
  if (!malDigitado(v)) return "";
  return v.length >= 5 || tentou ? DICA_HHMM : "";
}

function Horarios({
  rotulo,
  opens,
  closes,
  onChange,
  tentou = false,
  primeiroRef,
}: {
  rotulo: string;
  opens: string;
  closes: string;
  onChange: (campo: "opens" | "closes", valor: string) => void;
  /** Depois de tentar salvar: campo vazio fica destacado. */
  tentou?: boolean;
  /** Recebe o campo vazio (abertura, senao fechamento) para a tela focar nele. */
  primeiroRef?: Ref<TextInput>;
}) {
  const refAbre = primeiroRef && emBranco(opens) ? primeiroRef : undefined;
  const refFecha = primeiroRef && !emBranco(opens) && emBranco(closes) ? primeiroRef : undefined;
  return (
    <View className="flex-row gap-3">
      <View className="flex-1">
        <NwInput
          ref={refAbre}
          label="Abre"
          placeholder="08:00"
          value={opens}
          onChangeText={(t) => onChange("opens", maskTime(t))}
          keyboardType="number-pad"
          maxLength={5}
          accessibilityLabel={`${rotulo} abre`}
          destacado={tentou && emBranco(opens)}
          error={dicaDoCampo(opens, tentou)}
        />
      </View>
      <View className="flex-1">
        <NwInput
          ref={refFecha}
          label="Fecha"
          placeholder="18:00"
          value={closes}
          onChangeText={(t) => onChange("closes", maskTime(t))}
          keyboardType="number-pad"
          maxLength={5}
          accessibilityLabel={`${rotulo} fecha`}
          destacado={tentou && emBranco(closes)}
          error={dicaDoCampo(closes, tentou)}
        />
      </View>
    </View>
  );
}

/** Resumo de um dia recolhido: "Fechado", "08:00 às 18:00" ou "Sem horário" (em branco). */
export function resumoDoDia(dia: DiaSemanal): string {
  if (!dia.closed && (emBranco(dia.opens) || emBranco(dia.closes))) return "Sem horário";
  return descreverHorario(dia);
}

/**
 * Uma linha da semana: o dia, o interruptor aberto/fechado e os horarios.
 * agenda-recolhida (DEC-452): com `recolhivel`, os campos ficam escondidos e a
 * linha mostra so o resumo; o toque no dia abre e fecha. Dia com erro depois de
 * tentar salvar abre sozinho, para o profissional ver o que falta.
 */
export function DiaDaSemanaLinha({
  dia,
  onChange,
  tentou = false,
  primeiroRef,
  recolhivel = false,
}: {
  dia: DiaSemanal;
  onChange: (dia: DiaSemanal) => void;
  tentou?: boolean;
  primeiroRef?: Ref<TextInput>;
  recolhivel?: boolean;
}) {
  const tema = useTema();
  const { interruptor } = tema;
  const nome = nomeDoDia(dia.day);
  const [aberto, setAberto] = useState(false);
  const comErro = tentou && !!erroDoDia(dia);
  const mostraCampos = !dia.closed && (!recolhivel || aberto || comErro);
  const Seta = mostraCampos ? ChevronUp : ChevronDown;

  const interruptorDoDia = (
    <Switch
      value={!dia.closed}
      onValueChange={(abre) => onChange({ ...dia, closed: !abre })}
      accessibilityLabel={`${nome} aberto`}
      {...interruptor}
    />
  );

  return (
    <View testID={recolhivel ? `dia-${dia.day}` : undefined} className="bg-vupth-surface rounded-card p-4 gap-2">
      {recolhivel ? (
        <View className="flex-row items-center justify-between gap-3">
          <Pressable
            testID={`dia-${dia.day}-titulo`}
            accessibilityRole="button"
            accessibilityState={{ expanded: mostraCampos, disabled: dia.closed }}
            accessibilityLabel={`${nome}, ${resumoDoDia(dia)}`}
            disabled={dia.closed}
            onPress={() => setAberto((v) => !v)}
            className="flex-1 flex-row items-center gap-2"
          >
            <View className="flex-1">
              <Text className="font-heading text-base text-vupth-textPrimary">{nome}</Text>
              <Text
                testID={`dia-${dia.day}-resumo`}
                className={`font-body text-sm ${comErro ? "text-vupth-danger" : "text-vupth-textSecondary"}`}
              >
                {resumoDoDia(dia)}
              </Text>
            </View>
            {!dia.closed && <Seta size={18} color={tema.cores.textSecondary} />}
          </Pressable>
          {interruptorDoDia}
        </View>
      ) : (
        <View className="flex-row items-center justify-between">
          <Text className="font-heading text-base text-vupth-textPrimary">{nome}</Text>
          <View className="flex-row items-center gap-2">
            <Text className="font-body text-sm text-vupth-textSecondary">
              {dia.closed ? "Fechado" : "Aberto"}
            </Text>
            {interruptorDoDia}
          </View>
        </View>
      )}
      {mostraCampos && (
        <Horarios
          rotulo={nome}
          opens={dia.opens ?? ""}
          closes={dia.closes ?? ""}
          onChange={(campo, valor) => onChange({ ...dia, [campo]: valor })}
          tentou={tentou}
          primeiroRef={primeiroRef}
        />
      )}
    </View>
  );
}

/** Criar a excecao de UMA data (horario proprio ou fechado). */
export function DataEspecialForm({
  hoje,
  salvando,
  onAdicionar,
}: {
  /** "AAAA-MM-DD" — injetado para o teste nao depender do relogio. */
  hoje: string;
  salvando?: boolean;
  onAdicionar: (dataIso: string, h: HorarioDoDia) => void;
}) {
  const { interruptor } = useTema();
  const [data, setData] = useState("");
  const [fechado, setFechado] = useState(false);
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const adicionar = () => {
    const iso = dataBrParaIso(data);
    if (!iso) return setErro("Informe a data no formato DD/MM/AAAA.");
    // O passado e documento (D5): o backend recusaria de qualquer jeito.
    if (iso < hoje) return setErro("Só dá para definir datas de hoje em diante.");
    const h = { closed: fechado, opens, closes };
    const e = erroDoDia(h);
    if (e) return setErro(e.charAt(0).toUpperCase() + e.slice(1));
    setErro(null);
    onAdicionar(iso, h);
  };

  return (
    <View className="bg-vupth-surface rounded-card p-4 gap-2">
      <NwInput
        label="Data"
        placeholder="DD/MM/AAAA"
        value={data}
        onChangeText={(t) => setData(maskDate(t))}
        keyboardType="number-pad"
        accessibilityLabel="Data"
      />
      <View className="flex-row items-center justify-between">
        <Text className="font-body text-sm text-vupth-textSecondary">Fechado nesse dia</Text>
        <Switch
          value={fechado}
          onValueChange={setFechado}
          accessibilityLabel="Fechado nesse dia"
          {...interruptor}
        />
      </View>
      {!fechado && (
        <Horarios
          rotulo="Data especial"
          opens={opens}
          closes={closes}
          onChange={(campo, valor) => (campo === "opens" ? setOpens(valor) : setCloses(valor))}
        />
      )}
      {erro && <Text className="font-body text-xs text-vupth-danger">{erro}</Text>}
      <NwButton
        title="Adicionar data especial"
        variant="vupthOutline"
        onPress={adicionar}
        isLoading={salvando}
      />
    </View>
  );
}

/** As excecoes ja criadas (so de hoje em diante — o backend nao devolve as passadas). */
export function ListaDeExcecoes({
  excecoes,
  removendo,
  onRemover,
}: {
  excecoes: Excecao[];
  removendo?: string | null;
  onRemover: (dataIso: string) => void;
}) {
  if (excecoes.length === 0) {
    return (
      <Text className="font-body text-sm text-vupth-textSecondary">
        Nenhuma data especial. Use abaixo para um feriado ou um dia com horário diferente.
      </Text>
    );
  }
  return (
    <View className="gap-2">
      {excecoes.map((e) => {
        const br = isoParaBr(e.date);
        return (
          <View key={e.date} className="flex-row items-center justify-between bg-vupth-surface rounded-card px-4 py-3">
            <View>
              <Text className="font-heading text-sm text-vupth-textPrimary">{br}</Text>
              <Text className="font-body text-sm text-vupth-textSecondary">{descreverHorario(e)}</Text>
            </View>
            <NwButton
              title="Remover"
              variant="outlineDanger"
              className="h-9 px-4"
              isLoading={removendo === e.date}
              onPress={() => onRemover(e.date)}
              accessibilityLabel={`Remover ${br}`}
            />
          </View>
        );
      })}
    </View>
  );
}
