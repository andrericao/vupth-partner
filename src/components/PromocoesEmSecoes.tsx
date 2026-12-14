import { useCallback, useEffect, useState, type ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import { NwButton } from "@components/nw/Button";
import { CardDeCampanha } from "@components/CardDeCampanha";
import { PromocaoEncerradaModal, type MotivoDaPromocao } from "@components/PromocaoEncerradaModal";
import { compartilharComAviso } from "@lib/compartilharComAviso";
import {
  meuLinkDeIndicacao,
  clientesQueChegaram,
  aReceber,
  andamentoDaCampanha,
  numerosDaCampanha,
  dinheiroDaCampanha,
  temDinheiroPorCampanha,
  participarDaCampanha,
  mensagemDaAdesao,
  type MeuLink,
} from "@lib/indicacao";
import {
  campanhasAtivas,
  minhasCampanhas,
  usarCupom,
  mensagemDoCupom,
  beneficioDaCampanha,
  validadeDaCampanha,
  validadeAoAtivar,
  estadoDaCampanha,
  diasDaCampanha,
  estadoDoPrazo,
  motivoDoErro,
  valorDoCard,
  type Campanha,
} from "@lib/campanhas";
import {
  separarEmSecoes,
  dinheiroDaIndicacao,
  abaInicial,
  juntarPagina,
  totalDePassadas,
  type AbaDasPromocoes,
} from "@lib/secoesDePromocoes";

// promocoes-em-secoes (Andre, 05/11): a tela Promocoes em Ativas, Disponiveis e
// Passadas (regras em secoesDePromocoes.ts). Sem campanha de link, o cartao "SEU
// LINK" geral fica em cima, como antes (link-de-indicacao, DEC-70). Cada carga
// falha sozinha: sem /referrals/me os cupons aparecem; sem os cupons, o link.
type Props = {
  /** GET /referrals/me; com `pagina`, as encerradas vem uma pagina por vez. */
  carregar?: (pagina?: number) => Promise<MeuLink>;
  listarNoAr?: () => Promise<Campanha[]>;
  listarCupons?: () => Promise<Campanha[]>;
  participar?: (id: string) => Promise<void>;
  usar?: (codigo: string) => Promise<Campanha>;
  compartilhar?: typeof compartilharComAviso;
  /** Muda quando outro bloco (o campo Cupom) ativou algo: recarrega. */
  versao?: number;
  /** Avisa que a pessoa entrou numa campanha (o carrossel da Home deixa de mostra-la). */
  aoMudar?: () => void;
  /** Veio do card da Home: abre esta campanha em Disponiveis, ja com o Participar. */
  campanhaAberta?: string;
};

const MENSAGEM = { titulo: "Vupth", mensagem: "Entre na fila da barbearia pelo app Vupth:" };

// campanhas-visual (Andre, 08/11, opcao A do mockup S105): cada secao tem um contador e uma
// linha que explica; o Participar ja aparece no card disponivel; as Passadas viram uma lista
// compacta, sem o ticket. campanhas-abas-no-topo (PAR-9, Andre 14/11, proposta B): o titulo e o
// contador sobem para as abas no topo e so uma secao aparece por vez.
function Secao({ legenda, testID, children }: { legenda?: string; testID: string; children: ReactNode }) {
  return (
    <View testID={testID} className="mt-4 gap-3">
      {legenda ? <Text className="font-body text-xs text-vupth-textSecondary">{legenda}</Text> : null}
      {children}
    </View>
  );
}

const ABAS: { key: AbaDasPromocoes; rotulo: string; testID: string }[] = [
  { key: "ativas", rotulo: "Ativas", testID: "promocoes-ativas" },
  { key: "disponiveis", rotulo: "Disponíveis", testID: "promocoes-disponiveis" },
  { key: "passadas", rotulo: "Passadas", testID: "promocoes-passadas" },
];

// As abas em pilula, como as do Relatorio (AbasDoRelatorio): "Ativas · 1".
function AbasDasPromocoes({
  aba,
  onMudar,
  contadores,
}: {
  aba: AbaDasPromocoes;
  onMudar: (aba: AbaDasPromocoes) => void;
  contadores: Record<AbaDasPromocoes, number>;
}) {
  return (
    <View testID="abas-das-promocoes" className="flex-row bg-vupth-surface rounded-full p-1 gap-0.5 mt-4">
      {ABAS.map((a) => {
        const ativa = aba === a.key;
        return (
          <Pressable
            key={a.key}
            testID={`aba-${a.testID}`}
            onPress={() => onMudar(a.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: ativa }}
            className={`flex-1 items-center justify-center py-2 rounded-full active:opacity-70 ${
              ativa ? "bg-vupth-selecionado" : ""
            }`}
          >
            <Text
              numberOfLines={1}
              className={`font-heading text-xs ${ativa ? "text-vupth-onSelecionado" : "text-vupth-textSecondary"}`}
            >
              {`${a.rotulo} · `}
              <Text testID={`${a.testID}-contador`}>{contadores[a.key]}</Text>
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Vazia({ texto }: { texto: string }) {
  return (
    <Text testID="promocoes-vazia" className="font-body text-sm text-vupth-textSecondary mt-6 text-center">
      {texto}
    </Text>
  );
}

// Os numeros da campanha ativa, lado a lado (eram a linha "0 chegaram · 0 concluiram o corte").
function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <View className="flex-1 bg-vupth-background rounded-lg px-3 py-2">
      <Text className="font-body text-f11 text-vupth-textSecondary">{rotulo}</Text>
      <Text className="font-display text-base text-vupth-textPrimary">{valor}</Text>
    </View>
  );
}

// Uma campanha passada: uma linha so, nome e valor, com o selo do estado.
function LinhaPassada({
  campanha,
  linha,
  selo,
  onPress,
  testID,
}: {
  campanha: Pick<Campanha, "type" | "value_amount" | "value_percent" | "name">;
  linha?: string | null;
  selo: string;
  onPress?: () => void;
  testID: string;
}) {
  const conteudo = (
    <View className="flex-row items-center justify-between gap-3 bg-vupth-surface rounded-xl px-3.5 py-3">
      <View className="flex-1">
        <Text className="font-heading text-sm text-vupth-textPrimary">{`${campanha.name} · ${valorDoCard(campanha)}`}</Text>
        {linha ? <Text className="font-body text-xs text-vupth-textSecondary mt-0.5">{linha}</Text> : null}
      </View>
      <View testID={`${testID}-estado`} className="border border-vupth-border rounded-full px-2 py-0.5">
        <Text className="font-body text-f11 font-bold text-vupth-textSecondary">{selo}</Text>
      </View>
    </View>
  );
  if (!onPress) return <View testID={testID}>{conteudo}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={campanha.name}
      onPress={onPress}
      className="active:opacity-80"
    >
      {conteudo}
    </Pressable>
  );
}

export function PromocoesEmSecoes({
  carregar = meuLinkDeIndicacao,
  listarNoAr = campanhasAtivas,
  listarCupons = minhasCampanhas,
  participar = participarDaCampanha,
  usar = usarCupom,
  compartilhar = compartilharComAviso,
  versao = 0,
  aoMudar,
  campanhaAberta,
}: Props) {
  const [meu, setMeu] = useState<MeuLink | null>(null);
  const [noAr, setNoAr] = useState<Campanha[]>([]);
  const [cupons, setCupons] = useState<Campanha[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDoTicket, setErroDoTicket] = useState<{ id: string; mensagem: string } | null>(null);
  const [ativandoId, setAtivandoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<MotivoDaPromocao | null>(null);
  const [explicando, setExplicando] = useState<string | null>(null);
  // A tela fica montada entre uma visita e outra: outro card da Home troca a campanha aberta.
  const [campanhaVista, setCampanhaVista] = useState<string | undefined>(undefined);
  // A aba que a pessoa tocou; sem toque, a aba sai dos dados (abaInicial).
  const [abaEscolhida, setAbaEscolhida] = useState<AbaDasPromocoes | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  if (campanhaAberta !== campanhaVista) {
    setCampanhaVista(campanhaAberta);
    if (campanhaAberta) {
      setExplicando(campanhaAberta);
      setAbaEscolhida(null);
    }
  }

  const recarregar = useCallback(() => {
    carregar(0)
      .then(setMeu)
      .catch(() => {});
    listarNoAr()
      .then(setNoAr)
      .catch(() => {});
    listarCupons()
      .then(setCupons)
      .catch(() => {});
  }, [carregar, listarNoAr, listarCupons]);

  useEffect(() => {
    recarregar();
  }, [recarregar, versao]);

  const s = separarEmSecoes({ meu, noAr, cupons });
  const aba = abaEscolhida ?? abaInicial(s, campanhaAberta);

  const carregarMais = async () => {
    if (!meu?.past?.has_next || carregandoMais) return;
    setCarregandoMais(true);
    try {
      const nova = await carregar(meu.past.page + 1);
      setMeu((atual) => juntarPagina(atual, nova));
    } catch {
      // a lista que ja esta na tela fica; o botao continua para tentar de novo
    } finally {
      setCarregandoMais(false);
    }
  };
  const dinheiro = dinheiroDaIndicacao(meu);
  const semCampanhaDeLink = (meu?.campaigns ?? []).length === 0;

  const entrar = async (c: Campanha) => {
    setErro(null);
    const fora = estadoDoPrazo(c);
    if (fora) {
      setMotivo(fora);
      return;
    }
    try {
      await participar(c.id);
      setExplicando(null);
      setAbaEscolhida("ativas");
      recarregar();
      aoMudar?.();
    } catch (e) {
      const recusa = motivoDoErro(e);
      if (recusa) setMotivo(recusa);
      else setErro(mensagemDaAdesao(e));
    }
  };

  const ativar = async (c: Campanha) => {
    setErroDoTicket(null);
    setAtivandoId(c.id);
    try {
      const nova = await usar(c.code as string);
      setCupons((atuais) => [nova, ...atuais.filter((x) => x.id !== nova.id)]);
      aoMudar?.();
    } catch (e) {
      const recusa = motivoDoErro(e);
      if (recusa) setMotivo(recusa);
      else setErroDoTicket({ id: c.id, mensagem: mensagemDoCupom(e) });
    } finally {
      setAtivandoId(null);
    }
  };

  // O dinheiro mora no bloco da campanha quando ha uma so; com varias, um total embaixo.
  const linhasDoDinheiro = (
    <>
      {dinheiro.receber ? (
        <Text testID="link-indicacao-receber" className="font-heading text-xs text-vupth-onGreenTint mt-2">
          {dinheiro.receber}
        </Text>
      ) : null}
      {dinheiro.liberar ? (
        <Text testID="link-indicacao-liberar" className="font-body text-xs text-vupth-onGreenTint mt-1">
          {dinheiro.liberar}
        </Text>
      ) : null}
    </>
  );
  // dinheiro-por-campanha (Andre 13/11, Backend 1bd9c8d): com o contrato novo cada cartao mostra
  // o dinheiro dele (as encerradas tambem) e o total sai; Backend antigo segue como antes.
  const porCampanha = temDinheiroPorCampanha(meu?.campaigns);
  const dinheiroNoCartao = !porCampanha && s.linksAtivos.length === 1;

  const nAtivas = s.linksAtivos.length + s.cuponsAtivos.length;
  const nDisponiveis = s.linksDisponiveis.length + s.cuponsDisponiveis.length;
  const nPassadas = totalDePassadas(s, meu);
  const temAlguma = nAtivas + nDisponiveis + nPassadas > 0;

  return (
    <View testID="link-indicacao" className="mb-6">
      {meu && semCampanhaDeLink ? (
        <View testID="link-indicacao-geral" className="bg-vupth-surface rounded-card px-4 py-4">
          <Text className="font-body text-f11 font-bold tracking-wider text-vupth-textSecondary">SEU LINK</Text>
          <Text selectable testID="link-indicacao-link" className="font-heading text-sm text-vupth-textPrimary mt-1">
            {meu.link}
          </Text>
          <Text testID="link-indicacao-clientes" className="font-body text-xs text-vupth-textSecondary mt-1">
            {clientesQueChegaram(meu.referred_clients)}
          </Text>
          {aReceber(meu) ? (
            <Text testID="link-indicacao-receber" className="font-heading text-xs text-vupth-textPrimary mt-1">
              {aReceber(meu)}
            </Text>
          ) : null}
          {dinheiro.liberar ? (
            <Text testID="link-indicacao-liberar" className="font-body text-xs text-vupth-textSecondary mt-1">
              {dinheiro.liberar}
            </Text>
          ) : null}
          <NwButton
            title="Compartilhar"
            className="mt-3"
            testID="link-indicacao-compartilhar"
            onPress={() => compartilhar(meu.link, MENSAGEM)}
          />
        </View>
      ) : null}

      {temAlguma ? (
        <AbasDasPromocoes
          aba={aba}
          onMudar={setAbaEscolhida}
          contadores={{ ativas: nAtivas, disponiveis: nDisponiveis, passadas: nPassadas }}
        />
      ) : null}

      {temAlguma && aba === "ativas" && nAtivas === 0 ? (
        <Vazia texto="Nenhuma campanha ativa. Veja as Disponíveis." />
      ) : null}
      {temAlguma && aba === "disponiveis" && nDisponiveis === 0 ? (
        <Vazia texto="Nenhuma campanha disponível agora." />
      ) : null}
      {temAlguma && aba === "passadas" && nPassadas === 0 ? <Vazia texto="Nenhuma campanha passada." /> : null}

      {aba === "ativas" && nAtivas > 0 ? (
        <Secao legenda="Você participa. Compartilhe o link para ganhar." testID="promocoes-ativas">
          {s.linksAtivos.map(({ link: c, base }) => (
            <View key={c.campaign_id} testID="link-indicacao-campanha">
              <CardDeCampanha
                campanha={base ?? { type: "REFERRAL_BONUS", name: c.name }}
                linha={base ? validadeDaCampanha(base) : null}
              >
                <View
                  testID={`link-indicacao-numeros-${c.campaign_id}`}
                  accessible
                  accessibilityLabel={andamentoDaCampanha(c)}
                  className="flex-row gap-2 mt-3"
                >
                  <Numero rotulo="Chegaram" valor={numerosDaCampanha(c).chegaram} />
                  <Numero rotulo="Concluíram o atendimento" valor={numerosDaCampanha(c).concluiram} />
                </View>
                <Text
                  selectable
                  testID={`link-indicacao-link-${c.campaign_id}`}
                  className="font-heading text-xs text-vupth-onGreenTint mt-2"
                >
                  {c.link}
                </Text>
                {dinheiroNoCartao ? linhasDoDinheiro : null}
                {porCampanha && dinheiroDaCampanha(c).length > 0 ? (
                  <Text
                    testID={`link-indicacao-dinheiro-${c.campaign_id}`}
                    className="font-heading text-xs text-vupth-onGreenTint mt-2"
                  >
                    {dinheiroDaCampanha(c).join(" · ")}
                  </Text>
                ) : null}
                <NwButton
                  title="Compartilhar link"
                  variant="vupthOutline"
                  className="h-12 mt-3"
                  testID="link-indicacao-campanha-compartilhar"
                  onPress={() => compartilhar(c.link, MENSAGEM)}
                />
              </CardDeCampanha>
            </View>
          ))}
          {!porCampanha && s.linksAtivos.length > 1 ? <View className="px-1">{linhasDoDinheiro}</View> : null}
          {s.cuponsAtivos.map((c) => (
            <CardDeCampanha
              key={c.id}
              campanha={c}
              linha={[beneficioDaCampanha(c), validadeDaCampanha(c)].filter(Boolean).join(" · ")}
              estado={estadoDoPrazo(c)}
              codigo={c.code}
              onPress={estadoDoPrazo(c) ? () => setMotivo(estadoDoPrazo(c)) : undefined}
              testID="cupom-campanha"
              acessibilidade={c.name}
            />
          ))}
        </Secao>
      ) : null}

      {aba === "disponiveis" && nDisponiveis > 0 ? (
        <Secao legenda="Entre com um toque." testID="promocoes-disponiveis">
          {s.linksDisponiveis.map((c) => (
            <CardDeCampanha
              key={c.id}
              campanha={c}
              linha={[beneficioDaCampanha(c), validadeDaCampanha(c)].filter(Boolean).join(" · ")}
              estado={estadoDoPrazo(c)}
              onPress={() => setExplicando((atual) => (atual === c.id ? null : c.id))}
              testID="link-indicacao-aberta"
              acessibilidade={c.name}
            >
              {explicando === c.id && (
                <View testID="link-indicacao-explicacao" className="mt-3 gap-1">
                  {c.description ? (
                    <Text className="font-body text-xs text-vupth-onGreenTint">{c.description}</Text>
                  ) : null}
                  <Text className="font-body text-xs text-vupth-onGreenTint">
                    {`Vale ${diasDaCampanha(c)}, para qualquer serviço.`}
                  </Text>
                  {validadeAoAtivar(c) ? (
                    <Text className="font-body text-xs text-vupth-onGreenTint">{`${validadeAoAtivar(c)}.`}</Text>
                  ) : null}
                </View>
              )}
              {/* opcao A: o Participar fica no card, sem tocar antes; o toque so abre a explicacao */}
              <NwButton
                title="Participar"
                className="mt-3"
                testID="link-indicacao-participar"
                onPress={() => entrar(c)}
              />
            </CardDeCampanha>
          ))}
          {s.cuponsDisponiveis.map((c) => (
            <View key={c.id} testID="cupom-ativavel">
              <CardDeCampanha
                campanha={c}
                linha={[beneficioDaCampanha(c), validadeDaCampanha(c)].filter(Boolean).join(" · ")}
                codigo={c.code}
                testID="cupom-ativavel-card"
                acessibilidade={c.name}
              >
                <NwButton
                  title="Ativar"
                  variant="vupthOutline"
                  className="h-12 mt-3"
                  isLoading={ativandoId === c.id}
                  testID={`cupom-ativar-${c.id}`}
                  onPress={() => ativar(c)}
                />
                {erroDoTicket?.id === c.id ? (
                  <Text testID={`cupom-ativar-erro-${c.id}`} className="font-body text-xs text-vupth-onGreenTint mt-2">
                    {erroDoTicket.mensagem}
                  </Text>
                ) : null}
              </CardDeCampanha>
            </View>
          ))}
        </Secao>
      ) : null}

      {aba === "passadas" && nPassadas > 0 ? (
        <Secao testID="promocoes-passadas">
          {s.linksPassados.map(({ link: c, base }) => (
            <LinhaPassada
              key={c.campaign_id}
              campanha={base ?? { type: "REFERRAL_BONUS", name: c.name }}
              linha={[andamentoDaCampanha(c), ...dinheiroDaCampanha(c)].join(" · ")}
              selo="Encerrada"
              testID="link-indicacao-passada"
            />
          ))}
          {s.cuponsPassados.map((c) => (
            <LinhaPassada
              key={c.id}
              campanha={c}
              linha={[beneficioDaCampanha(c), validadeDaCampanha(c), c.code ? `Código: ${c.code}` : null]
                .filter(Boolean)
                .join(" · ")}
              selo={c.status === "USED" ? estadoDaCampanha(c) ?? "Usado" : "Encerrada"}
              onPress={c.status !== "USED" ? () => setMotivo("ENCERRADA") : undefined}
              testID="cupom-passado"
            />
          ))}
          {meu?.past?.has_next ? (
            <NwButton
              title="Carregar mais"
              variant="secondary"
              isLoading={carregandoMais}
              testID="promocoes-passadas-carregar-mais"
              onPress={carregarMais}
            />
          ) : null}
        </Secao>
      ) : null}

      <PromocaoEncerradaModal motivo={motivo} aoFechar={() => setMotivo(null)} />
      {erro ? (
        <Text testID="link-indicacao-erro" className="font-body text-xs text-vupth-textSecondary mt-2">
          {erro}
        </Text>
      ) : null}
    </View>
  );
}
