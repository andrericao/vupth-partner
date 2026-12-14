import { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { NwButton } from "@components/nw/Button";
import { getApiErrorMessage } from "@lib/api";
import { isoDate } from "@lib/time";
import { useTema } from "@hooks/useTema";
import type { Cores } from "@theme/tema";
import { mesesDaJanela, rotuloDeUmMes, semanasDoMes } from "@lib/mesDaAgenda";
import { janelaDeLiberar, janelaDoMes } from "@lib/agendaLiberada";
import {
  abrirDias,
  buscarAgendaAberta,
  estadoDoDia,
  podeAbrir,
  repetirAgendaPadrao,
  type DiaDaAgenda,
  type EstadoDoDia,
} from "@lib/agendaAberta";

type Props = {
  hoje?: Date;
  buscar?: typeof buscarAgendaAberta;
  abrir?: typeof abrirDias;
  repetir?: typeof repetirAgendaPadrao;
};

const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

function diaDoMes(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

type Visual = { fundo: string; borda: string; texto: string; tracejado?: boolean };

/** A cor de cada estado: so tokens do tema (DEC-116), claro e escuro. */
function visualDoEstado(e: EstadoDoDia, c: Cores): Visual {
  switch (e) {
    case "aberto":
      return { fundo: c.green, borda: c.green, texto: c.onGreen };
    case "selecionado":
      return { fundo: c.accentBlue, borda: c.accentBlue, texto: c.onAccentBlue };
    case "livre":
      return { fundo: "transparent", borda: c.border, texto: c.textPrimary };
    case "indisponivel":
      return { fundo: "transparent", borda: c.border, texto: c.textPlaceholder, tracejado: true };
    default:
      return { fundo: "transparent", borda: "transparent", texto: c.textPlaceholder };
  }
}

const DESCRICAO: Record<EstadoDoDia, string> = {
  passado: "já passou",
  aberto: "aberto",
  selecionado: "selecionado para abrir",
  livre: "para abrir",
  indisponivel: "indisponível",
};

const LEGENDA: { estado: EstadoDoDia | "hoje"; texto: string }[] = [
  { estado: "passado", texto: "Dia que já passou" },
  { estado: "hoje", texto: "Hoje (contorno)" },
  { estado: "aberto", texto: "Dia aberto" },
  { estado: "selecionado", texto: "Selecionado para abrir (toque de novo para desmarcar)" },
  { estado: "livre", texto: "Dia para abrir" },
  { estado: "indisponivel", texto: "Indisponível (loja fechada)" },
];

/**
 * abrir-agenda (Andre, 31/10, DEC-130): os proximos 31 dias como dots. Cheio =
 * dia que voce abriu; vazio = dia para abrir (toque para marcar); apagado = dia
 * que nao da para abrir (loja fechada). Abre os marcados, ou repete a agenda
 * padrao para o mes todo. Nada amarra: pode abrir so alguns dias.
 * calendario-abrir-agenda (Andre, 01/12): um mes inteiro por vez, com seta
 * para trocar; tocar de novo desmarca; cores por estado e legenda embaixo.
 * As cores vao em `style` (do tema), nao em classe condicional: a troca de
 * classe no Pressable nao repintava o dia desmarcado.
 */
export function AbrirAgenda({
  hoje = new Date(),
  buscar = buscarAgendaAberta,
  abrir = abrirDias,
  repetir = repetirAgendaPadrao,
}: Props) {
  const [dias, setDias] = useState<DiaDaAgenda[] | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);
  const { cores } = useTema();
  // agenda-liberada-e-solicitacao (DEC-302): sem o limite de 1 mes. O calendario
  // vai ate um ano a frente e busca so o mes que mostra.
  const janela = janelaDeLiberar(hoje);
  const meses = mesesDaJanela(janela.from, janela.to);
  const [indiceDoMes, setIndiceDoMes] = useState(0);
  const mesAtual = meses[Math.min(indiceDoMes, meses.length - 1)];
  const { from, to } = janelaDoMes(mesAtual, hoje);
  const hojeIso = isoDate(hoje);

  // `versao` sobe depois de abrir: o efeito busca de novo (sem setState no corpo).
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    buscar(from, to)
      .then((d) => vivo && setDias(d))
      .catch(() => {
        if (!vivo) return;
        setDias([]);
        setMensagem({ texto: "Não foi possível carregar a sua agenda.", erro: true });
      });
    return () => {
      vivo = false;
    };
  }, [buscar, from, to, versao]);

  const tocar = (d: DiaDaAgenda) => {
    if (!podeAbrir(d)) return;
    setMarcados((m) => (m.includes(d.date) ? m.filter((x) => x !== d.date) : [...m, d.date]));
  };

  const executar = async (acao: () => Promise<void>, ok: string) => {
    setSalvando(true);
    setMensagem(null);
    try {
      await acao();
      setMarcados([]);
      setMensagem({ texto: ok, erro: false });
      setVersao((v) => v + 1);
    } catch (e: any) {
      setMensagem({ texto: getApiErrorMessage(e, "Não foi possível abrir a agenda."), erro: true });
    } finally {
      setSalvando(false);
    }
  };

  if (!dias) return null;
  const abertos = dias.filter((d) => d.openedByMe).length;
  const soSolicitacoes = dias.some((d) => d.openedByMe && !d.agendaReleased);
  const escolhidos = dias.filter((d) => marcados.includes(d.date));
  const porData = new Map(dias.map((d) => [d.date, d]));

  return (
    <View testID="abrir-agenda" className="bg-vupth-surface rounded-card p-4 gap-3">
      <Text className="font-heading text-base text-vupth-textPrimary">Abrir a agenda</Text>
      <Text className="font-body text-xs text-vupth-textSecondary">
        {abertos === 0
          ? "Você ainda não abriu nenhum dia neste mês. Toque nos dias que quer abrir ou repita a sua agenda padrão."
          : `Você abriu ${abertos} ${abertos === 1 ? "dia" : "dias"} neste mês. Toque nos vazios para abrir mais.`}
      </Text>
      {soSolicitacoes && (
        <Text testID="agenda-so-solicitacoes" className="font-body text-xs text-vupth-textSecondary">
          Nos dias abertos, por enquanto só chegam solicitações. Para o cliente agendar direto, monte a sua agenda.
        </Text>
      )}
      <View className="flex-row items-center justify-between">
        <Pressable
          testID="agenda-mes-anterior"
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          disabled={indiceDoMes === 0}
          onPress={() => {
            setMarcados([]);
            setIndiceDoMes((i) => Math.max(0, i - 1));
          }}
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
          onPress={() => {
            setMarcados([]);
            setIndiceDoMes((i) => Math.min(meses.length - 1, i + 1));
          }}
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
              const estado = estadoDoDia(date, hojeIso, d, marcados.includes(date));
              const v = visualDoEstado(estado, cores);
              const ehHoje = date === hojeIso;
              return (
                <View key={i} className="flex-1 aspect-square p-0.5">
                  <Pressable
                    testID={`agenda-dot-${date}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Dia ${diaDoMes(date)}${ehHoje ? ", hoje" : ""}, ${DESCRICAO[estado]}`}
                    accessibilityState={{ selected: estado === "selecionado", disabled: !d || !podeAbrir(d) }}
                    disabled={!d || !podeAbrir(d) || date < hojeIso}
                    onPress={() => d && tocar(d)}
                    style={{
                      flex: 1,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: v.fundo,
                      borderColor: ehHoje ? cores.textPrimary : v.borda,
                      borderWidth: ehHoje ? 2 : 1,
                      borderStyle: v.tracejado && !ehHoje ? "dashed" : "solid",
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
      <View testID="agenda-legenda" className="gap-1">
        {LEGENDA.map(({ estado, texto }) => {
          const v =
            estado === "hoje"
              ? { fundo: "transparent", borda: cores.textPrimary, texto: "", tracejado: false }
              : visualDoEstado(estado, cores);
          return (
            <View key={estado} testID={`agenda-legenda-${estado}`} className="flex-row items-center gap-2">
              <View
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 4,
                  backgroundColor: v.fundo,
                  borderColor: estado === "passado" ? cores.textPlaceholder : v.borda,
                  borderWidth: estado === "hoje" ? 2 : 1,
                  borderStyle: v.tracejado ? "dashed" : "solid",
                }}
              />
              <Text className="font-body text-xs text-vupth-textSecondary">{texto}</Text>
            </View>
          );
        })}
      </View>
      {!!mensagem && (
        <Text
          testID="abrir-agenda-mensagem"
          className={`font-body text-sm ${mensagem.erro ? "text-vupth-danger" : "text-vupth-textPrimary"}`}
        >
          {mensagem.texto}
        </Text>
      )}
      <NwButton
        title={
          escolhidos.length > 0
            ? `Abrir ${escolhidos.length} ${escolhidos.length === 1 ? "dia" : "dias"}`
            : "Abrir os dias marcados"
        }
        testID="abrir-agenda-abrir"
        disabled={salvando || escolhidos.length === 0}
        onPress={() => executar(() => abrir(escolhidos), "Dias abertos.")}
      />
      <NwButton
        title="Repetir a minha agenda padrão"
        variant="vupthOutline"
        testID="abrir-agenda-repetir"
        disabled={salvando}
        onPress={() => executar(() => repetir(from, to), "Agenda padrão aberta para o mês.")}
      />
    </View>
  );
}
