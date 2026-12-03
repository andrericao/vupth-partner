import { render, fireEvent, waitFor, within } from "@testing-library/react-native";
import { PromocoesEmSecoes } from "@components/PromocoesEmSecoes";

jest.mock("@lib/api", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  getApiErrorMessage: (_e: any, fallback: string) => fallback,
  API_ENV: "staging",
}));

// promocoes-em-secoes (Andre, 05/11) e, herdados do LinkDeIndicacao: link-de-indicacao
// (DEC-70), compartilhe-e-ganhe (DEC-113), participar-da-promocao e DEC-124.
jest.setTimeout(20000);

const MEU = { code: "ABC234", link: "https://vupth.pages.dev/i/ABC234", referred_clients: 1 };
const ABERTA = { id: "c1", name: "Indique e ganhe", type: "REFERRAL_BONUS", value_amount: 5 };
const LINK_C1 = { campaign_id: "c1", name: "Indique e ganhe", link: "https://x/i/ABC?c=c1", referred: 0, credited: 0 };
const NO_AR_CUPOM = { id: "d1", name: "Dez por cento", type: "DISCOUNT", value_percent: 10, code: "DEZ10" };
const nada = () => jest.fn().mockResolvedValue([]);

type P = Parameters<typeof PromocoesEmSecoes>[0];
const montar = (p: P = {}) =>
  render(
    <PromocoesEmSecoes
      carregar={jest.fn().mockResolvedValue(MEU)}
      listarNoAr={nada()}
      listarCupons={nada()}
      participar={jest.fn()}
      usar={jest.fn()}
      compartilhar={jest.fn().mockResolvedValue(undefined)}
      {...p}
    />
  );

describe("PromocoesEmSecoes", () => {
  // o primeiro render a frio carrega o NwButton, o card e o css-interop (ci-teste-linkdeindicacao-timeout)
  beforeAll(async () => {
    const r = montar();
    await r.findByTestId("link-indicacao-link", {}, { timeout: 20000 });
    r.unmount();
  }, 30000);

  describe("sem campanha de link: o cartao SEU LINK", () => {
    it("mostra o link, quantos chegaram e o a receber", async () => {
      const r = montar({ carregar: jest.fn().mockResolvedValue({ ...MEU, credited_clients: 1, to_receive: 5 }) });
      expect((await r.findByTestId("link-indicacao-link")).props.children).toBe(MEU.link);
      expect(r.getByText("SEU LINK")).toBeTruthy();
      expect(r.getByTestId("link-indicacao-clientes").props.children).toBe("1 cliente chegou pelo seu link.");
      expect(r.getByTestId("link-indicacao-receber").props.children).toBe("1 concluiu o atendimento · R$ 5,00 a receber");
    });

    it("Compartilhar manda o link", async () => {
      const compartilhar = jest.fn().mockResolvedValue(undefined);
      const r = montar({ compartilhar });
      fireEvent.press(await r.findByTestId("link-indicacao-compartilhar"));
      expect(compartilhar).toHaveBeenCalledWith(MEU.link, expect.objectContaining({ titulo: "Vupth" }));
    });

    it("sem /referrals/me nao ha cartao do link, mas os cupons aparecem", async () => {
      const r = montar({
        carregar: jest.fn().mockRejectedValue(new Error("403")),
        listarCupons: jest.fn().mockResolvedValue([{ ...NO_AR_CUPOM, status: "ACTIVE" }]),
      });
      expect(await r.findByTestId("promocoes-ativas")).toBeTruthy();
      expect(r.queryByTestId("link-indicacao-geral")).toBeNull();
    });
  });

  describe("as tres secoes", () => {
    it("Ativas: o cartao da campanha traz o link, os numeros dela e o dinheiro, num bloco so", async () => {
      const r = montar({
        carregar: jest.fn().mockResolvedValue({
          ...MEU,
          campaigns: [{ ...LINK_C1, referred: 1, credited: 1 }],
          to_receive: 5,
          pending_release: 5,
        }),
        listarNoAr: jest.fn().mockResolvedValue([ABERTA]),
      });
      const ativas = await r.findByTestId("promocoes-ativas");
      const cartao = within(ativas).getByTestId("link-indicacao-campanha");
      // campanhas-visual (opcao A): os numeros lado a lado; o leitor de tela ouve a frase inteira
      const numeros = within(cartao).getByTestId("link-indicacao-numeros-c1");
      expect(numeros.props.accessibilityLabel).toBe("1 chegou · 1 concluiu o atendimento");
      expect(within(numeros).getByText("Chegaram")).toBeTruthy();
      expect(within(numeros).getByText("Concluíram o atendimento")).toBeTruthy();
      // campanhas-abas-no-topo (proposta B): o titulo e o contador moram na aba, que abre selecionada
      expect(r.getByTestId("aba-promocoes-ativas").props.accessibilityState).toMatchObject({ selected: true });
      expect(r.getByTestId("promocoes-ativas-contador").props.children).toBe(1);
      expect(within(cartao).getByTestId("link-indicacao-receber").props.children).toBe("R$ 5,00 a receber");
      expect(within(cartao).getByTestId("link-indicacao-liberar").props.children).toBe("R$ 5,00 a liberar pelo VUPTH");
      // os numeros batem: nada de "1 cliente chegou pelo seu link" fora do cartao
      expect(r.queryByTestId("link-indicacao-clientes")).toBeNull();
      expect(r.queryByText("SEU LINK")).toBeNull();
      expect(r.queryByTestId("promocoes-disponiveis")).toBeNull();
    });

    it("com duas campanhas ativas, cada uma com o seu Compartilhar e o dinheiro num total embaixo", async () => {
      const compartilhar = jest.fn().mockResolvedValue(undefined);
      const r = montar({
        compartilhar,
        carregar: jest.fn().mockResolvedValue({
          ...MEU,
          campaigns: [LINK_C1, { ...LINK_C1, campaign_id: "c2", name: "Segunda", link: "https://x/i/ABC?c=c2" }],
          to_receive: 10,
        }),
      });
      await r.findByTestId("link-indicacao-link-c1");
      const cartoes = r.getAllByTestId("link-indicacao-campanha");
      expect(cartoes).toHaveLength(2);
      expect(within(cartoes[0]).queryByTestId("link-indicacao-receber")).toBeNull();
      expect(r.getByTestId("link-indicacao-receber").props.children).toBe("R$ 10,00 a receber");
      fireEvent.press(r.getAllByTestId("link-indicacao-campanha-compartilhar")[1]);
      expect(compartilhar).toHaveBeenCalledWith("https://x/i/ABC?c=c2", expect.objectContaining({ titulo: "Vupth" }));
    });

    it("dinheiro-por-campanha: cada cartao com o dinheiro dele, sem total; a encerrada vai para Passadas sem Compartilhar", async () => {
      const r = montar({
        carregar: jest.fn().mockResolvedValue({
          ...MEU,
          to_receive: 15,
          pending_release: 5,
          campaigns: [
            { ...LINK_C1, running: true, to_receive: 10, pending_release: 5, received: 20 },
            { ...LINK_C1, campaign_id: "c2", name: "Segunda", link: "https://x/i/ABC?c=c2", running: true, to_receive: 0, pending_release: 0, received: 0 },
            { ...LINK_C1, campaign_id: "c3", name: "Antiga", link: "https://x/i/ABC?c=c3", running: false, to_receive: 5, pending_release: 0, received: 30 },
          ],
        }),
      });
      expect((await r.findByTestId("link-indicacao-dinheiro-c1")).props.children).toBe(
        "R$ 5,00 a liberar pelo VUPTH · R$ 10,00 a receber · R$ 20,00 recebido"
      );
      // a campanha sem dinheiro nao ganha a linha; o total da raiz sai (cada cartao ja diz o seu)
      expect(r.queryByTestId("link-indicacao-dinheiro-c2")).toBeNull();
      expect(r.queryByTestId("link-indicacao-receber")).toBeNull();
      expect(r.queryByTestId("link-indicacao-liberar")).toBeNull();
      // a encerrada: so consulta, com o dinheiro dela e sem Compartilhar
      expect(r.getAllByTestId("link-indicacao-campanha")).toHaveLength(2);
      expect(r.getAllByTestId("link-indicacao-campanha-compartilhar")).toHaveLength(2);
      fireEvent.press(r.getByTestId("aba-promocoes-passadas"));
      const passada = r.getByTestId("link-indicacao-passada");
      expect(
        within(passada).getByText("0 chegaram · 0 concluíram o atendimento · R$ 5,00 a receber · R$ 30,00 recebido")
      ).toBeTruthy();
      expect(r.queryByTestId("link-indicacao-link-c3")).toBeNull();
    });

    it("dinheiro-por-campanha: uma campanha so, com o contrato novo, mostra o dinheiro dela e nao o da raiz", async () => {
      const r = montar({
        carregar: jest.fn().mockResolvedValue({
          ...MEU,
          to_receive: 99,
          campaigns: [{ ...LINK_C1, running: true, to_receive: 5, pending_release: 0, received: 0 }],
        }),
      });
      expect((await r.findByTestId("link-indicacao-dinheiro-c1")).props.children).toBe("R$ 5,00 a receber");
      expect(r.queryByTestId("link-indicacao-receber")).toBeNull();
    });

    it("Passadas: o cupom vencido em 28/10 e a campanha de link vencida, so para consulta", async () => {
      const r = montar({
        carregar: jest.fn().mockResolvedValue({
          ...MEU,
          campaigns: [{ ...LINK_C1, ends_at: "2026-10-28T23:59:00-03:00" }],
        }),
        listarCupons: jest.fn().mockResolvedValue([
          { ...NO_AR_CUPOM, id: "v", status: "ACTIVE", ends_at: "2026-10-28T23:59:00-03:00" },
          { ...NO_AR_CUPOM, id: "u", status: "USED" },
        ]),
      });
      const passadas = await r.findByTestId("promocoes-passadas");
      expect(within(passadas).getByTestId("link-indicacao-passada-estado")).toBeTruthy();
      expect(within(passadas).getAllByTestId("cupom-passado")).toHaveLength(2);
      // campanhas-visual (opcao A): titulo, contador e lista compacta, sem o ticket
      // sem nada ativo nem disponivel, abre direto na aba Passadas
      expect(r.getByTestId("aba-promocoes-passadas").props.accessibilityState).toMatchObject({ selected: true });
      expect(r.getByTestId("promocoes-passadas-contador").props.children).toBe(3);
      expect(within(passadas).queryByTestId("cupom-passado-valor")).toBeNull();
      expect(within(passadas).getAllByText("Dez por cento · 10%")).toHaveLength(2);
      expect(r.queryByTestId("promocoes-ativas")).toBeNull();
      // tocar no vencido abre Promocao encerrada
      fireEvent.press(within(passadas).getAllByTestId("cupom-passado")[0]);
      expect(r.getByTestId("promocao-modal-titulo").props.children).toBe("Promoção encerrada");
    });
  });

  describe("Disponiveis: Participar (link)", () => {
    it("campanha-do-card-sem-participar: vindo do card da Home, ja abre com o Participar", async () => {
      const r = montar({ listarNoAr: jest.fn().mockResolvedValue([ABERTA]), campanhaAberta: "c1" });
      expect(await r.findByTestId("link-indicacao-participar")).toBeTruthy();
    });

    it("tocar no card abre a explicacao; Participar entra, recarrega e o cartao vai para Ativas", async () => {
      const carregar = jest
        .fn()
        .mockResolvedValueOnce(MEU)
        .mockResolvedValue({ ...MEU, campaigns: [LINK_C1], pending_release: 5 });
      const participar = jest.fn().mockResolvedValue(undefined);
      const aoMudar = jest.fn();
      const r = montar({
        carregar,
        participar,
        aoMudar,
        listarNoAr: jest.fn().mockResolvedValue([{ ...ABERTA, description: "R$ 5 por cliente que cortar." }]),
      });
      const card = await r.findByTestId("link-indicacao-aberta");
      // campanhas-visual (opcao A): o Participar ja esta no card; o toque so abre a explicacao
      expect(r.getByTestId("link-indicacao-participar")).toBeTruthy();
      expect(r.queryByTestId("link-indicacao-explicacao")).toBeNull();
      fireEvent.press(card);
      expect(r.getByText("R$ 5 por cliente que cortar.")).toBeTruthy();
      expect(r.getByText("Vale todos os dias, para qualquer serviço.")).toBeTruthy();
      fireEvent.press(r.getByTestId("link-indicacao-participar"));
      expect(participar).toHaveBeenCalledWith("c1");
      expect(await r.findByTestId("link-indicacao-campanha")).toBeTruthy();
      expect(r.queryByTestId("link-indicacao-aberta")).toBeNull();
      expect(aoMudar).toHaveBeenCalled();
    });

    it("tocar de novo recolhe a explicacao", async () => {
      const r = montar({ listarNoAr: jest.fn().mockResolvedValue([ABERTA]) });
      const card = await r.findByTestId("link-indicacao-aberta");
      fireEvent.press(card);
      expect(r.getByTestId("link-indicacao-explicacao")).toBeTruthy();
      fireEvent.press(card);
      expect(r.queryByTestId("link-indicacao-explicacao")).toBeNull();
    });

    it("adesao recusada mostra a frase e continua oferecendo", async () => {
      const participar = jest.fn().mockRejectedValue({ response: { data: { code: "CAMPAIGN_NOT_FOR_YOU" } } });
      const r = montar({ participar, listarNoAr: jest.fn().mockResolvedValue([ABERTA]) });
      fireEvent.press(await r.findByTestId("link-indicacao-aberta"));
      fireEvent.press(r.getByTestId("link-indicacao-participar"));
      expect((await r.findByTestId("link-indicacao-erro")).props.children).toBe("Esta campanha não é para o seu perfil.");
      expect(r.getByTestId("link-indicacao-participar")).toBeTruthy();
    });

    it("esgotada abre o modal sem chamar o Backend; CAMPAIGN_SOLD_OUT tambem", async () => {
      const participar = jest.fn();
      const r = montar({ participar, listarNoAr: jest.fn().mockResolvedValue([{ ...ABERTA, remaining_slots: 0 }]) });
      fireEvent.press(await r.findByTestId("link-indicacao-aberta"));
      fireEvent.press(r.getByTestId("link-indicacao-participar"));
      expect(r.getByTestId("promocao-modal-titulo").props.children).toBe("Promoção esgotada");
      expect(participar).not.toHaveBeenCalled();
      r.unmount();

      const recusa = jest.fn().mockRejectedValue({ response: { data: { code: "CAMPAIGN_SOLD_OUT" } } });
      const r2 = montar({ participar: recusa, listarNoAr: jest.fn().mockResolvedValue([ABERTA]) });
      fireEvent.press(await r2.findByTestId("link-indicacao-aberta"));
      fireEvent.press(r2.getByTestId("link-indicacao-participar"));
      expect((await r2.findByTestId("promocao-modal-titulo")).props.children).toBe("Promoção esgotada");
      expect(r2.queryByTestId("link-indicacao-erro")).toBeNull();
    });
  });

  describe("Disponiveis: Ativar (cupom)", () => {
    it("ativar chama o Backend com o codigo e o cupom vai para Ativas", async () => {
      const usar = jest.fn().mockResolvedValue({ ...NO_AR_CUPOM, status: "ACTIVE" });
      const aoMudar = jest.fn();
      const r = montar({ usar, aoMudar, listarNoAr: jest.fn().mockResolvedValue([NO_AR_CUPOM]) });
      expect((await r.findByTestId("cupom-ativavel-card-codigo")).props.children).toBe("Código: DEZ10");
      fireEvent.press(r.getByTestId("cupom-ativar-d1"));
      await waitFor(() => expect(usar).toHaveBeenCalledWith("DEZ10"));
      expect(await r.findByTestId("cupom-campanha")).toBeTruthy();
      expect(r.queryByTestId("cupom-ativavel")).toBeNull();
      expect(aoMudar).toHaveBeenCalled();
    });

    it("recusa: a frase do Backend embaixo do ticket; encerrada: o modal", async () => {
      const usar = jest.fn().mockRejectedValue({ response: { data: { code: "CAMPAIGN_NOT_FOR_YOU" } } });
      const r = montar({ usar, listarNoAr: jest.fn().mockResolvedValue([NO_AR_CUPOM]) });
      fireEvent.press(await r.findByTestId("cupom-ativar-d1"));
      expect((await r.findByTestId("cupom-ativar-erro-d1")).props.children).toBe("Este cupom não é para o seu perfil.");
      r.unmount();

      const fim = jest.fn().mockRejectedValue({ response: { data: { code: "CAMPAIGN_ENDED" } } });
      const r2 = montar({ usar: fim, listarNoAr: jest.fn().mockResolvedValue([NO_AR_CUPOM]) });
      fireEvent.press(await r2.findByTestId("cupom-ativar-d1"));
      expect((await r2.findByTestId("promocao-modal-titulo")).props.children).toBe("Promoção encerrada");
    });
  });

  it("a versao nova (cupom ativado no campo) recarrega as secoes", async () => {
    const listarCupons = jest.fn().mockResolvedValue([]);
    const r = montar({ listarCupons });
    await waitFor(() => expect(listarCupons).toHaveBeenCalledTimes(1));
    r.rerender(
      <PromocoesEmSecoes
        carregar={jest.fn().mockResolvedValue(MEU)}
        listarNoAr={nada()}
        listarCupons={listarCupons}
        versao={1}
      />
    );
    await waitFor(() => expect(listarCupons).toHaveBeenCalledTimes(2));
  });

  // campanhas-abas-no-topo (PAR-9, Andre 14/11, proposta B): abas no topo, uma secao por vez,
  // Passadas com paginacao (GET /referrals/me?page=&size=).
  describe("abas no topo", () => {
    const PASSADA = (id: string) => ({ ...LINK_C1, campaign_id: id, name: `Antiga ${id}`, running: false });

    it("abre em Ativas e troca de aba com um toque; a aba vazia diz que nao ha nada", async () => {
      const r = montar({
        carregar: jest.fn().mockResolvedValue({ ...MEU, campaigns: [{ ...LINK_C1, running: true }] }),
      });
      expect(await r.findByTestId("promocoes-ativas")).toBeTruthy();
      expect(r.getByTestId("promocoes-disponiveis-contador").props.children).toBe(0);
      fireEvent.press(r.getByTestId("aba-promocoes-disponiveis"));
      expect(r.queryByTestId("promocoes-ativas")).toBeNull();
      expect(r.getByTestId("promocoes-vazia").props.children).toBe("Nenhuma campanha disponível agora.");
      expect(r.getByTestId("aba-promocoes-disponiveis").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("sem nenhuma ativa, abre em Disponiveis; vindo do card da Home tambem", async () => {
      const r = montar({ listarNoAr: jest.fn().mockResolvedValue([ABERTA]) });
      expect(await r.findByTestId("promocoes-disponiveis")).toBeTruthy();
      expect(r.getByTestId("aba-promocoes-disponiveis").props.accessibilityState).toMatchObject({ selected: true });
    });

    it("sem nenhuma campanha, nao ha abas", async () => {
      const r = montar();
      await r.findByTestId("link-indicacao-geral");
      expect(r.queryByTestId("abas-das-promocoes")).toBeNull();
    });

    it("Passadas: pede a 1a pagina, conta o total do Backend e o Carregar mais traz a seguinte", async () => {
      const carregar = jest
        .fn()
        .mockResolvedValueOnce({
          ...MEU,
          campaigns: [PASSADA("p1"), PASSADA("p2")],
          past: { page: 0, size: 20, total: 3, total_pages: 2, has_next: true },
        })
        .mockResolvedValueOnce({
          ...MEU,
          campaigns: [PASSADA("p3")],
          past: { page: 1, size: 20, total: 3, total_pages: 2, has_next: false },
        });
      const r = montar({ carregar });
      expect(await r.findByTestId("promocoes-passadas")).toBeTruthy();
      expect(carregar).toHaveBeenCalledWith(0);
      expect(r.getByTestId("promocoes-passadas-contador").props.children).toBe(3);
      expect(r.getAllByTestId("link-indicacao-passada")).toHaveLength(2);
      fireEvent.press(r.getByTestId("promocoes-passadas-carregar-mais"));
      await waitFor(() => expect(carregar).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(r.getAllByTestId("link-indicacao-passada")).toHaveLength(3));
      expect(carregar).toHaveBeenLastCalledWith(1);
      expect(r.queryByTestId("promocoes-passadas-carregar-mais")).toBeNull();
    });

    it("Carregar mais que falha deixa a lista e o botao para tentar de novo", async () => {
      const carregar = jest
        .fn()
        .mockResolvedValueOnce({
          ...MEU,
          campaigns: [PASSADA("p1")],
          past: { page: 0, size: 20, total: 2, total_pages: 2, has_next: true },
        })
        .mockRejectedValueOnce(new Error("rede"));
      const r = montar({ carregar });
      fireEvent.press(await r.findByTestId("promocoes-passadas-carregar-mais"));
      await waitFor(() => expect(carregar).toHaveBeenCalledTimes(2));
      expect(r.getAllByTestId("link-indicacao-passada")).toHaveLength(1);
      expect(r.getByTestId("promocoes-passadas-carregar-mais")).toBeTruthy();
    });
  });
});
