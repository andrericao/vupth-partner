import { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { NwButton } from "@components/nw/Button";
import { NwInput } from "@components/nw/Input";
import { getApiErrorMessage } from "@lib/api";
import { avisar, confirmar } from "@lib/confirmar";
import { isoDate, isValidTime, maskTime } from "@lib/time";
import { useTema } from "@hooks/useTema";
import type { Cores } from "@theme/tema";
import { mesesDaJanela, rotuloDeUmMes, semanasDoMes } from "@lib/mesDaAgenda";
import { janelaDeLiberar, janelaDoMes } from "@lib/agendaLiberada";
import {
  abrirDias,
  buscarAgendaAberta,
  podeAbrir,
  repetirAgendaPadrao,
  type DiaDaAgenda,
} from "@lib/agendaAberta";
import {
  estadoNaSelecao,
  estadoNosHorarios,
  nomeDaData,
  resumoDaLiberacao,
  type EstadoNaSelecao,
} from "@lib/abrirAgendaEmDoisPassos";

type Props = {
  hoje?: Date;
  buscar?: typeof buscarAgendaAberta;
  abrir?: typeof abrirDias;
  repetir?: typeof repetirAgendaPadrao;
  perguntar?: typeof confirmar;
  avisarImpl?: typeof avisar;
};

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

function diaDoMes(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

type Visual = { fundo: string; borda: string; texto: string };

/** So tokens do tema (DEC-116), claro e escuro, como no mockup aprovado (DEC-467). */
function visual(e: EstadoNaSelecao, c: Cores): Visual {
  switch (e) {
    case "liberado":
      return { fundo: c.greenTint, borda: c.greenTint, texto: c.onGreenTint };
    case "selecionado":
      return { fundo: c.green, borda: c.onGreen, texto: c.onGreen };
    case "nao-liberado":
      return { fundo: c.surfaceAlt, borda: c.border, texto: c.textPrimary };
    default:
      return { fundo: "transparent", borda: "transparent", texto: c.textPlaceholder };
  }
}

const DESCRICAO: Record<EstadoNaSelecao, string> = {
  apagado: "indisponível",
  liberado: "liberado",
  "nao-liberado": "não liberado",
  selecionado: "selecionado",
};

const LEGENDA: { estado: EstadoNaSelecao; texto: string }[] = [
  { estado: "liberado", texto: "Liberado" },
  { estado: "nao-liberado", texto: "Não liberado" },
  { estado: "selecionado", texto: "Selecionado" },
];

type Horario = { opens: string; closes: string };

/**
 * abertura-de-agenda-por-calendario (DEC-467, mockup aprovado em 22/12): o
 * profissional libera a agenda em 2 telas. 1 de 2 · Selecionar dias: o
 * calendario com troca de mes; o toque marca e desmarca. 2 de 2 · Definicao de
 * horarios: o mesmo calendario, so os dias escolhidos respondem ao toque; o toque
 * abre o card do horario daquele dia; Salvar confirma e libera tudo de uma vez.
 * Dia liberado nao gera aviso de solicitacao: o cliente marca direto (DEC-460).
 * A escolha vale entre os meses (trocar de mes nao desmarca).
 */
export function AbrirAgenda({
  hoje = new Date(),
  buscar = buscarAgendaAberta,
  abrir = abrirDias,
  repetir = repetirAgendaPadrao,
  perguntar = confirmar,
  avisarImpl = avisar,
}: Props) {
  const { cores } = useTema();
  const [dias, setDias] = useState<DiaDaAgenda[] | null>(null);
  const [passo, setPasso] = useState<1 | 2>(1);
  const [escolhidos, setEscolhidos] = useState<Record<string, DiaDaAgenda>>({});
  const [horarios, setHorarios] = useState<Record<string, Horario>>({});
  const [diaAtual, setDiaAtual] = useState<string | null>(null);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  // Sem o limite de 1 mes (DEC-302): ate um ano a frente, buscando so o mes visivel.
  const janela = janelaDeLiberar(hoje);
  const meses = mesesDaJanela(janela.from, janela.to);
  const [indiceDoMes, setIndiceDoMes] = useState(0);
  const mesAtual = meses[Math.min(indiceDoMes, meses.length - 1)];
  const { from, to } = janelaDoMes(mesAtual, hoje);
  const hojeIso = isoDate(hoje);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    buscar(from, to)
      .then((d) => {
        if (!vivo) return;
        setDias(d);
        setFalhou(false);
      })
      .catch(() => {
        if (!vivo) return;
        setDias([]);
        setFalhou(true);
      });
    return () => {
      vivo = false;
    };
  }, [buscar, from, to, versao]);

  if (!dias) return null;
  const porData = new Map(dias.map((d) => [d.date, d]));
  const datasEscolhidas = Object.keys(escolhidos).sort();
  const soSolicitacoes = dias.some((d) => d.openedByMe && !d.agendaReleased);

  // O servidor manda "09:00:00"; o card e a validacao usam HH:MM.
  const padraoDe = (date: string): Horario => ({
    opens: (escolhidos[date]?.opens ?? "").slice(0, 5),
    closes: (escolhidos[date]?.closes ?? "").slice(0, 5),
  });
  const horarioDe = (date: string): Horario => horarios[date] ?? padraoDe(date);

  const tocarNaSelecao = (d: DiaDaAgenda) => {
    if (!podeAbrir(d)) return;
    setEscolhidos((e) => {
      const novo = { ...e };
      if (novo[d.date]) delete novo[d.date];
      else novo[d.date] = d;
      return novo;
    });
  };

  const seguir = async () => {
    if (datasEscolhidas.length === 0) {
      await avisarImpl({ titulo: "Nenhum dia selecionado", mensagem: "Clique em pelo menos uma data para continuar." });
      return;
    }
    setMensagem(null);
    setDiaAtual(null);
    setTentou(false);
    setPasso(2);
  };

  const salvar = async () => {
    const invalido = datasEscolhidas.find((date) => {
      const h = horarioDe(date);
      return !isValidTime(h.opens) || !isValidTime(h.closes);
    });
    if (invalido) {
      setTentou(true);
      setDiaAtual(invalido);
      await avisarImpl({ titulo: "Horário inválido", mensagem: `${nomeDaData(invalido)}: use HH:MM, ex.: 08:00.` });
      return;
    }
    const proprios = datasEscolhidas.filter((date) => {
      const h = horarios[date];
      const p = padraoDe(date);
      return !!h && (h.opens !== p.opens || h.closes !== p.closes);
    });
    const ok = await perguntar({
      titulo: "Liberar a agenda?",
      mensagem: resumoDaLiberacao(
        datasEscolhidas,
        proprios.map((date) => ({ date, ...horarioDe(date) })),
      ),
      confirmar: "Liberar",
      cancelar: "Revisar",
    });
    if (!ok) return;
    setSalvando(true);
    setMensagem(null);
    try {
      await abrir(datasEscolhidas.map((date) => ({ ...escolhidos[date], ...horarioDe(date) })));
      const n = datasEscolhidas.length;
      setEscolhidos({});
      setHorarios({});
      setDiaAtual(null);
      setPasso(1);
      setVersao((v) => v + 1);
      await avisarImpl({
        titulo: "Agenda liberada",
        mensagem: `${n === 1 ? "1 dia liberado" : `${n} dias liberados`}. Os clientes já podem marcar nesses dias.`,
      });
    } catch (e: any) {
      setMensagem({ texto: getApiErrorMessage(e, "Não foi possível liberar a agenda."), erro: true });
    } finally {
      setSalvando(false);
    }
  };

  const repetirPadrao = async () => {
    setSalvando(true);
    setMensagem(null);
    try {
      await repetir(from, to);
      setEscolhidos({});
      setHorarios({});
      setMensagem({ texto: "Agenda padrão aberta para o mês.", erro: false });
      setVersao((v) => v + 1);
    } catch (e: any) {
      setMensagem({ texto: getApiErrorMessage(e, "Não foi possível abrir a agenda."), erro: true });
    } finally {
      setSalvando(false);
    }
  };

  const atual = diaAtual ? horarioDe(diaAtual) : null;
  const mudarHorario = (campo: keyof Horario, valor: string) => {
    if (!diaAtual) return;
    setHorarios((h) => ({ ...h, [diaAtual]: { ...horarioDe(diaAtual), [campo]: maskTime(valor) } }));
  };

  return (
    <View testID="abrir-agenda" className="bg-vupth-surface rounded-card p-4 gap-3">
      <View>
        <Text className="font-body text-xs text-vupth-textSecondary">Liberar agenda</Text>
        <Text testID="abrir-agenda-passo" className="font-heading text-xl text-vupth-textPrimary">
          {passo === 1 ? "1 de 2 · Selecionar dias" : "2 de 2 · Definição de horários"}
        </Text>
        <Text className="font-body text-xs text-vupth-textSecondary">
          {passo === 1 ? "Clique nas datas para selecionar." : "Toque num dia selecionado para definir o horário."}
        </Text>
      </View>

      <View className="flex-row items-center justify-between">
        <Pressable
          testID="agenda-mes-anterior"
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          disabled={indiceDoMes === 0}
          onPress={() => setIndiceDoMes((i) => Math.max(0, i - 1))}
          hitSlop={8}
          style={{ opacity: indiceDoMes === 0 ? 0.3 : 1 }}
        >
          <ChevronLeft size={22} color={cores.textPrimary} />
        </Pressable>
        <Text testID="agenda-mes-ano" className="font-heading text-sm text-vupth-textPrimary">
          {rotuloDeUmMes(mesAtual)}
        </Text>
        <Pressable
          testID="agenda-mes-seguinte"
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          disabled={indiceDoMes >= meses.length - 1}
          onPress={() => setIndiceDoMes((i) => Math.min(meses.length - 1, i + 1))}
          hitSlop={8}
          style={{ opacity: indiceDoMes >= meses.length - 1 ? 0.3 : 1 }}
        >
          <ChevronRight size={22} color={cores.textPrimary} />
        </Pressable>
      </View>
      <View className="flex-row">
        {SEMANA.map((l, i) => (
          <Text key={i} className="flex-1 text-center font-body text-[10px] text-vupth-textSecondary">
            {l}
          </Text>
        ))}
      </View>
      <View testID="agenda-calendario" className="gap-1">
        {semanasDoMes(mesAtual).map((semana, s) => (
          <View key={s} className="flex-row">
            {semana.map((date, i) => {
              if (!date) return <View key={i} className="flex-1 aspect-square" />;
              const d = porData.get(date);
              const marcado = !!escolhidos[date];
              const estado =
                passo === 1
                  ? estadoNaSelecao(date, hojeIso, d, marcado)
                  : estadoNosHorarios(marcado);
              const tocavel = passo === 1 ? !!d && date >= hojeIso && podeAbrir(d) : marcado;
              const v = visual(estado, cores);
              const ehAtual = passo === 2 && date === diaAtual;
              const rotulo =
                passo === 2 && marcado ? "definir horário" : passo === 2 ? "fora da seleção" : DESCRICAO[estado];
              return (
                <View key={i} className="flex-1 aspect-square p-0.5">
                  <Pressable
                    testID={`agenda-dot-${date}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Dia ${diaDoMes(date)}, ${rotulo}`}
                    accessibilityState={{ selected: marcado, disabled: !tocavel }}
                    disabled={!tocavel}
                    onPress={() => {
                      if (passo === 1) {
                        if (d) tocarNaSelecao(d);
                      } else setDiaAtual(date);
                    }}
                    style={{
                      flex: 1,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: v.fundo,
                      borderColor: v.borda,
                      borderWidth: ehAtual ? 2 : 1,
                    }}
                  >
                    <Text style={{ color: v.texto }} className="font-body text-sm">
                      {diaDoMes(date)}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {passo === 1 && (
        <View testID="agenda-legenda" className="flex-row gap-4">
          {LEGENDA.map(({ estado, texto }) => {
            const v = visual(estado, cores);
            return (
              <View key={estado} testID={`agenda-legenda-${estado}`} className="flex-row items-center gap-1.5">
                <View
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 3,
                    backgroundColor: v.fundo,
                    borderColor: v.borda,
                    borderWidth: 1,
                  }}
                />
                <Text className="font-body text-xs text-vupth-textSecondary">{texto}</Text>
              </View>
            );
          })}
        </View>
      )}

      {passo === 2 && diaAtual && atual && (
        <View testID="agenda-card-do-dia" className="bg-vupth-background rounded-card p-3 gap-2">
          <View>
            <Text className="font-heading text-base text-vupth-textPrimary">{nomeDaData(diaAtual)}</Text>
            <Text className="font-body text-xs text-vupth-textSecondary">Horário deste dia</Text>
          </View>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <NwInput
                label="Abre"
                placeholder="08:00"
                value={atual.opens}
                onChangeText={(t) => mudarHorario("opens", t)}
                keyboardType="number-pad"
                maxLength={5}
                accessibilityLabel={`${nomeDaData(diaAtual)} abre`}
                error={tentou && !isValidTime(atual.opens) ? "Use HH:MM, ex.: 08:00" : ""}
              />
            </View>
            <View className="flex-1">
              <NwInput
                label="Fecha"
                placeholder="18:00"
                value={atual.closes}
                onChangeText={(t) => mudarHorario("closes", t)}
                keyboardType="number-pad"
                maxLength={5}
                accessibilityLabel={`${nomeDaData(diaAtual)} fecha`}
                error={tentou && !isValidTime(atual.closes) ? "Use HH:MM, ex.: 08:00" : ""}
              />
            </View>
          </View>
        </View>
      )}

      {soSolicitacoes && passo === 1 && (
        <Text testID="agenda-so-solicitacoes" className="font-body text-xs text-vupth-textSecondary">
          Nos dias abertos, por enquanto só chegam solicitações. Para o cliente agendar direto, monte a sua agenda.
        </Text>
      )}
      {falhou && (
        <View className="gap-2">
          <Text testID="abrir-agenda-falhou" className="font-body text-sm text-vupth-danger">
            Não foi possível carregar a sua agenda.
          </Text>
          <NwButton
            title="Tentar de novo"
            variant="vupthOutline"
            testID="abrir-agenda-tentar"
            onPress={() => setVersao((v) => v + 1)}
          />
        </View>
      )}
      {!!mensagem && (
        <Text
          testID="abrir-agenda-mensagem"
          className={`font-body text-sm ${mensagem.erro ? "text-vupth-danger" : "text-vupth-textPrimary"}`}
        >
          {mensagem.texto}
        </Text>
      )}

      {passo === 1 ? (
        <>
          <NwButton title="Seguinte" testID="abrir-agenda-seguinte" disabled={salvando} onPress={seguir} />
          <NwButton
            title="Repetir a minha agenda padrão"
            variant="vupthOutline"
            testID="abrir-agenda-repetir"
            disabled={salvando}
            onPress={repetirPadrao}
          />
        </>
      ) : (
        <>
          <NwButton title="Salvar" testID="abrir-agenda-salvar" isLoading={salvando} onPress={salvar} />
          <NwButton
            title="Voltar"
            variant="vupthGhost"
            testID="abrir-agenda-voltar"
            disabled={salvando}
            onPress={() => setPasso(1)}
          />
        </>
      )}
    </View>
  );
}
