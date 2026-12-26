import MockAdapter from "axios-mock-adapter";
import * as SecureStore from "expo-secure-store";
import { api } from "@lib/api";
import { useEstablishmentStore } from "../establishment.store";
import { useAuthStore } from "../auth.store";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const mock = new MockAdapter(api);

const ESTABLISHMENT_RESPONSE = {
  id: "estab-uuid-1",
  name: "Barbearia Teste",
  service_type: "BARBER",
  status: "ACTIVE",
  open_status: "CLOSED",
  owner_id: "uuid-1",
  phone: null,
  instagram: null,
  opening_time: null,
  closing_time: null,
  // normalizeEstablishment sempre popula (null sem endereco embutido) — sem
  // isto o toEqual de objeto inteiro quebra.
  address: null,
  created_at: "2026-05-17T10:00:00",
  message: "Establishment created!",
};

beforeEach(() => {
  useEstablishmentStore.setState({
    establishment: null,
    isLoading: false,
    error: null,
  });
  useAuthStore.setState({
    user: { id: "uuid-1", email: "owner@test.com", roles: ["CLIENT"] },
    isAuthenticated: true,
    isLoading: false,
  });
  mock.reset();
  jest.clearAllMocks();
});

describe("establishment.store", () => {
  describe("quickCreate", () => {
    it("calls POST /establishment/quick-create and stores result", async () => {
      mock
        .onPost("/establishment/quick-create")
        .reply(201, ESTABLISHMENT_RESPONSE);

      await useEstablishmentStore
        .getState()
        .quickCreate("Barbearia Teste", "BARBER");

      expect(mock.history.post[0].url).toBe("/establishment/quick-create");
      expect(JSON.parse(mock.history.post[0].data)).toEqual({
        name: "Barbearia Teste",
        serviceType: "BARBER",
      });

      const state = useEstablishmentStore.getState();
      // normalizeEstablishment completa a foto da loja: ausente = null.
      expect(state.establishment).toEqual({ ...ESTABLISHMENT_RESPONSE, url_image: null, available: undefined, hidden_reason: null });
      expect(state.error).toBeNull();
    });

    it("a loja nova vira a atual, e as outras do dono seguem na lista", async () => {
      const outra = { ...ESTABLISHMENT_RESPONSE, id: "outra", name: "Primeira loja" } as never;
      useEstablishmentStore.setState({ establishment: outra, lojas: [outra] });
      mock.onPost("/establishment/quick-create").reply(201, ESTABLISHMENT_RESPONSE);
      await useEstablishmentStore.getState().quickCreate("Barbearia Teste", "BARBER");
      const { establishment, lojas } = useEstablishmentStore.getState();
      expect(establishment?.id).toBe(ESTABLISHMENT_RESPONSE.id);
      expect(lojas.map((l) => l.id)).toEqual(["outra", ESTABLISHMENT_RESPONSE.id]);
      useEstablishmentStore.setState({ lojas: [] });
    });

    it("sets error on failure", async () => {
      mock.onPost("/establishment/quick-create").reply(500);

      await expect(
        useEstablishmentStore
          .getState()
          .quickCreate("Falha", "BARBER")
      ).rejects.toThrow();

      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });
  });

  describe("updateOpenStatus", () => {
    it("calls PATCH /establishment/{id}/open-status with OPEN", async () => {
      useEstablishmentStore.setState({
        establishment: ESTABLISHMENT_RESPONSE,
      });

      const updatedResponse = {
        id: "estab-uuid-1",
        name: "Barbearia Teste",
        services: [],
        serviceType: "BARBER",
        urlImage: null,
        ownerId: "uuid-1",
        open_status: "OPEN",
        status: "ACTIVE",
      };

      mock
        .onPatch("/establishment/estab-uuid-1/open-status")
        .reply(200, updatedResponse);

      await useEstablishmentStore
        .getState()
        .updateOpenStatus("estab-uuid-1", "OPEN");

      expect(mock.history.patch[0].url).toBe(
        "/establishment/estab-uuid-1/open-status"
      );
      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        openStatus: "OPEN",
      });
    });

    it("calls PATCH with CLOSED", async () => {
      mock
        .onPatch("/establishment/estab-uuid-1/open-status")
        .reply(200, { ...ESTABLISHMENT_RESPONSE, open_status: "CLOSED" });

      await useEstablishmentStore
        .getState()
        .updateOpenStatus("estab-uuid-1", "CLOSED");

      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        openStatus: "CLOSED",
      });
    });
  });

  describe("quickCreateProfessional", () => {
    it("calls POST /professional/quick-create with name and establishmentId", async () => {
      const profResponse = {
        id: "prof-uuid-1",
        name: "Carlos",
        specialty: "BARBER",
        establishment_id: "estab-uuid-1",
        establishment_name: "Barbearia Teste",
        is_available: true,
        message: "Professional created!",
      };

      mock.onPost("/professional/quick-create").reply(201, profResponse);

      const result = await useEstablishmentStore
        .getState()
        .quickCreateProfessional("Carlos", "estab-uuid-1", "BARBER");

      expect(mock.history.post[0].url).toBe("/professional/quick-create");
      expect(JSON.parse(mock.history.post[0].data)).toEqual({
        name: "Carlos",
        establishmentId: "estab-uuid-1",
        specialty: "BARBER",
      });
      expect(result).toEqual(profResponse);
    });

    it("sends specialty as undefined when not provided", async () => {
      const profResponse = {
        id: "prof-uuid-2",
        name: "Ana",
        specialty: null,
        establishment_id: "estab-uuid-1",
        establishment_name: "Barbearia Teste",
        is_available: true,
        message: "Professional created!",
      };

      mock.onPost("/professional/quick-create").reply(201, profResponse);

      await useEstablishmentStore
        .getState()
        .quickCreateProfessional("Ana", "estab-uuid-1");

      const sentData = JSON.parse(mock.history.post[0].data);
      expect(sentData.name).toBe("Ana");
      expect(sentData.establishmentId).toBe("estab-uuid-1");
    });
  });

  describe("searchByName", () => {
    it("calls GET /establishment?name=X and returns results", async () => {
      const establishments = [
        {
          id: "estab-uuid-1",
          services: ["BARBER"],
          name: "Barbearia do Andre",
          urlImage: null,
          ownerId: "uuid-1",
          open_status: "OPEN",
          status: "ACTIVE",
        },
        {
          id: "estab-uuid-2",
          services: ["BARBER"],
          name: "Barbearia Premium",
          urlImage: null,
          ownerId: "uuid-2",
          open_status: "CLOSED",
          status: "ACTIVE",
        },
      ];

      mock.onGet("/establishment", { params: { name: "Barbearia" } }).reply(200, establishments);

      const result = await useEstablishmentStore
        .getState()
        .searchByName("Barbearia");

      expect(mock.history.get[0].url).toBe("/establishment");
      expect(mock.history.get[0].params).toEqual({ name: "Barbearia" });
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("Barbearia do Andre");
    });

    it("returns empty array when no results", async () => {
      mock.onGet("/establishment", { params: { name: "xyz" } }).reply(200, []);

      const result = await useEstablishmentStore
        .getState()
        .searchByName("xyz");

      expect(result).toEqual([]);
    });

    it("calls GET /establishment without params when name is empty", async () => {
      const establishments = [
        {
          id: "estab-uuid-1",
          services: ["BARBER"],
          name: "Barbearia do Andre",
          urlImage: null,
          ownerId: "uuid-1",
          open_status: "OPEN",
          status: "ACTIVE",
        },
      ];

      mock.onGet("/establishment").reply(200, establishments);

      const result = await useEstablishmentStore
        .getState()
        .searchByName("");

      expect(mock.history.get[0].params).toEqual({});
      expect(result).toHaveLength(1);
    });
  });

  describe("addServiceItem", () => {
    it("calls POST /establishment/{id}/service-items", async () => {
      const serviceResponse = {
        id: "service-uuid-1",
        serviceItemType: "CORTE_MAQUINA",
        customName: "Corte Simples",
        price: 35.0,
        estimatedMinutes: 30,
      };

      mock
        .onPost("/establishment/estab-uuid-1/service-items")
        .reply(201, serviceResponse);

      const result = await useEstablishmentStore
        .getState()
        .addServiceItem("estab-uuid-1", "CORTE_MAQUINA", "Corte Simples", {
          price: 35.9,
          pro_receives: 33.5,
          base_price: 33.5,
        });

      expect(mock.history.post[0].url).toBe(
        "/establishment/estab-uuid-1/service-items"
      );
      expect(JSON.parse(mock.history.post[0].data)).toEqual({
        serviceItemType: "CORTE_MAQUINA",
        customName: "Corte Simples",
        // A divisao gravada vai junto (contrato de 18/09, snake_case do backend).
        price: 35.9,
        pro_receives: 33.5,
        base_price: 33.5,
      });
      expect(result).toEqual(serviceResponse);
    });
  });

  describe("fetchMine", () => {
    it("faixa-cpf-pendente (DEC-273): guarda available e hidden_reason do /mine", async () => {
      mock.onGet("/establishment/mine").reply(200, [{ ...ESTABLISHMENT_RESPONSE, available: false, hidden_reason: "CPF_PENDING" }]);
      await useEstablishmentStore.getState().fetchMine();
      expect(useEstablishmentStore.getState().establishment).toMatchObject({ available: false, hidden_reason: "CPF_PENDING" });
      mock.reset();
      mock.onGet("/establishment/mine").reply(200, [ESTABLISHMENT_RESPONSE]);
      await useEstablishmentStore.getState().fetchMine();
      expect(useEstablishmentStore.getState().establishment?.hidden_reason).toBeNull();
      expect(useEstablishmentStore.getState().establishment?.available).toBeUndefined();
    });

    it("calls GET /establishment/mine and stores the first establishment", async () => {
      mock.onGet("/establishment/mine").reply(200, [ESTABLISHMENT_RESPONSE]);

      await useEstablishmentStore.getState().fetchMine();

      expect(mock.history.get[0].url).toBe("/establishment/mine");
      expect(useEstablishmentStore.getState().establishment?.id).toBe(
        "estab-uuid-1"
      );
    });

    // QA 2026-07-22: o /mine ja embute o address (backend BUG4) e a store
    // dropava — o checklist ficava com "endereco pendente" fantasma quando o
    // GET rico falhava. Agora o normalize captura.
    it("captura o address embutido do /mine (fallback do checklist)", async () => {
      mock.onGet("/establishment/mine").reply(200, [
        {
          ...ESTABLISHMENT_RESPONSE,
          address: {
            street: "Rua A",
            number: "10",
            neighborhood: "Centro",
            city: "Natal",
            state: "RN",
            zipCode: "59.000-000",
          },
        },
      ]);

      await useEstablishmentStore.getState().fetchMine();

      expect(useEstablishmentStore.getState().establishment?.address?.neighborhood).toBe("Centro");
    });

    it("loja-sem-coordenada: guarda o locationStatus e o addressId quando o backend manda", async () => {
      mock.onGet("/establishment/mine").reply(200, [
        {
          ...ESTABLISHMENT_RESPONSE,
          address: { street: "Rua A", locationStatus: "UNRESOLVED", addressId: "addr-9" },
        },
      ]);

      await useEstablishmentStore.getState().fetchMine();

      const a = useEstablishmentStore.getState().establishment?.address;
      expect(a?.locationStatus).toBe("UNRESOLVED");
      expect(a?.addressId).toBe("addr-9");
    });

    it("sem address no /mine, o campo fica null (não inventa endereço)", async () => {
      mock.onGet("/establishment/mine").reply(200, [ESTABLISHMENT_RESPONSE]);

      await useEstablishmentStore.getState().fetchMine();

      expect(useEstablishmentStore.getState().establishment?.address).toBeNull();
    });

    it("keeps state when owner has no establishments", async () => {
      mock.onGet("/establishment/mine").reply(200, []);

      await useEstablishmentStore.getState().fetchMine();

      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });
  });

  describe("removeProfessional", () => {
    it("calls DELETE /establishment/{id}/professionals/{professionalId}", async () => {
      mock
        .onDelete("/establishment/estab-uuid-1/professionals/prof-uuid-1")
        .reply(204);

      await useEstablishmentStore
        .getState()
        .removeProfessional("estab-uuid-1", "prof-uuid-1");

      expect(mock.history.delete[0].url).toBe(
        "/establishment/estab-uuid-1/professionals/prof-uuid-1"
      );
    });

    it("rejects when the professional has an active attendance", async () => {
      mock
        .onDelete("/establishment/estab-uuid-1/professionals/prof-uuid-1")
        .reply(409, { message: "Professional has an active attendance" });

      await expect(
        useEstablishmentStore
          .getState()
          .removeProfessional("estab-uuid-1", "prof-uuid-1")
      ).rejects.toThrow();
    });
  });

  describe("a lista de lojas do Menu acompanha a loja atual", () => {
    const outra = { ...ESTABLISHMENT_RESPONSE, id: "estab-uuid-2", name: "Filial" };
    beforeEach(() => useEstablishmentStore.setState({ establishment: ESTABLISHMENT_RESPONSE, lojas: [ESTABLISHMENT_RESPONSE, outra] }));

    it("nome novo: muda na lista, e a outra loja fica igual", async () => {
      mock.onPatch("/establishment/estab-uuid-1/general-infos").reply(200, { ...ESTABLISHMENT_RESPONSE, name: "Nome novo" });
      await useEstablishmentStore.getState().updateGeneralInfos("estab-uuid-1", { name: "Nome novo" });
      expect(useEstablishmentStore.getState().lojas.map((l) => l.name)).toEqual(["Nome novo", "Filial"]);
    });

    it("foto nova: muda na loja, na lista e no aparelho", () => {
      useEstablishmentStore.getState().mudarFotoDaLoja("https://foto");
      const { establishment, lojas } = useEstablishmentStore.getState();
      expect(establishment?.url_image).toBe("https://foto");
      expect(lojas[0].url_image).toBe("https://foto");
      expect(lojas[1]).toEqual(outra);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), expect.stringContaining("https://foto"));
    });

    it("sem loja, a foto nao cria uma", () => {
      useEstablishmentStore.setState({ establishment: null });
      useEstablishmentStore.getState().mudarFotoDaLoja("https://foto");
      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });
  });

  describe("updateGeneralInfos", () => {
    it("calls PATCH /establishment/{id}/general-infos and updates the local name", async () => {
      useEstablishmentStore.setState({ establishment: ESTABLISHMENT_RESPONSE });
      mock
        .onPatch("/establishment/estab-uuid-1/general-infos")
        .reply(200, { ...ESTABLISHMENT_RESPONSE, name: "Barbearia Renomeada" });

      await useEstablishmentStore
        .getState()
        .updateGeneralInfos("estab-uuid-1", { name: "Barbearia Renomeada" });

      expect(mock.history.patch[0].url).toBe(
        "/establishment/estab-uuid-1/general-infos"
      );
      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        name: "Barbearia Renomeada",
      });
      expect(useEstablishmentStore.getState().establishment?.name).toBe(
        "Barbearia Renomeada"
      );
    });

    it("rejects when the PATCH fails", async () => {
      useEstablishmentStore.setState({ establishment: ESTABLISHMENT_RESPONSE });
      mock
        .onPatch("/establishment/estab-uuid-1/general-infos")
        .reply(403, { message: "Forbidden" });

      await expect(
        useEstablishmentStore
          .getState()
          .updateGeneralInfos("estab-uuid-1", { name: "x" })
      ).rejects.toThrow();
    });

    it("envia e guarda opening_time/closing_time", async () => {
      useEstablishmentStore.setState({ establishment: ESTABLISHMENT_RESPONSE });
      mock.onPatch("/establishment/estab-uuid-1/general-infos").reply(200, {
        ...ESTABLISHMENT_RESPONSE,
        opening_time: "09:00Z",
        closing_time: "18:00Z",
      });

      await useEstablishmentStore.getState().updateGeneralInfos("estab-uuid-1", {
        opening_time: "09:00:00Z",
        closing_time: "18:00:00Z",
      });

      expect(JSON.parse(mock.history.patch[0].data)).toEqual({
        opening_time: "09:00:00Z",
        closing_time: "18:00:00Z",
      });
      const est = useEstablishmentStore.getState().establishment;
      expect(est?.opening_time).toBe("09:00Z");
      expect(est?.closing_time).toBe("18:00Z");
    });
  });

  describe("searchProfessionals", () => {
    it("GET /professional com name e specialty (omite vazios)", async () => {
      const results = [
        { id: "p1", name: "Joao", specialty: "BARBER", nickname: "Jo", is_available: true },
      ];
      mock.onGet("/professional").reply(200, results);

      const out = await useEstablishmentStore
        .getState()
        .searchProfessionals("Joao", "");

      expect(mock.history.get[0].url).toBe("/professional");
      expect(mock.history.get[0].params).toEqual({ name: "Joao" });
      expect(out).toEqual(results);
    });

    it("sem termos envia params vazio", async () => {
      mock.onGet("/professional").reply(200, []);
      await useEstablishmentStore.getState().searchProfessionals();
      expect(mock.history.get[0].params).toEqual({});
    });
  });

  describe("fetchReport", () => {
    it("GET /establishment/{id}/reports com dateFrom/dateTo", async () => {
      const report = {
        totalAttendances: 30,
        totalRevenue: 1200,
        avgDurationMinutes: 28,
        topService: "CORTE_MAQUINA",
        topProfessional: "Joao",
        professionals: [{ id: "p1", name: "Joao", revenue: 800, attendances: 20 }],
      };
      mock.onGet("/establishment/estab-uuid-1/reports").reply(200, report);

      const out = await useEstablishmentStore
        .getState()
        .fetchReport("estab-uuid-1", "2026-06-01", "2026-06-17");

      expect(mock.history.get[0].url).toBe("/establishment/estab-uuid-1/reports");
      expect(mock.history.get[0].params).toEqual({ dateFrom: "2026-06-01", dateTo: "2026-06-17" });
      expect(out).toEqual(report);
    });
  });

  describe("inviteProfessional", () => {
    it("POST /establishment/{id}/affiliations { professionalId }", async () => {
      mock.onPost("/establishment/estab-uuid-1/affiliations").reply(201, {});

      await useEstablishmentStore
        .getState()
        .inviteProfessional("estab-uuid-1", "prof-uuid-9");

      expect(mock.history.post[0].url).toBe("/establishment/estab-uuid-1/affiliations");
      expect(JSON.parse(mock.history.post[0].data)).toEqual({ professionalId: "prof-uuid-9" });
    });

    it("rejeita em 409 (já afiliado/pendente)", async () => {
      mock
        .onPost("/establishment/estab-uuid-1/affiliations")
        .reply(409, { code: "AFFILIATION_ALREADY_PENDING" });

      await expect(
        useEstablishmentStore.getState().inviteProfessional("estab-uuid-1", "p1")
      ).rejects.toThrow();
    });
  });

  // convite-sem-conta (S30, contrato BAK 0774ad2): convidar por e-mail quem
  // ainda nao tem conta; quem ja e profissional recebe o convite comum.
  describe("convite por e-mail", () => {
    const CONVITE = {
      id: "inv-1",
      establishmentId: "estab-uuid-1",
      email: "nova@teste.com",
      status: "PENDING",
      createdAt: "2026-10-05T08:00:00",
      convertedAt: null,
      affiliationId: null,
    };

    it("inviteByEmail: POST /establishment/{id}/email-invitations { email } devolve o outcome", async () => {
      mock
        .onPost("/establishment/estab-uuid-1/email-invitations")
        .reply(201, { outcome: "WAITING_ACCOUNT", affiliation: null, emailInvitation: CONVITE });

      const r = await useEstablishmentStore
        .getState()
        .inviteByEmail("estab-uuid-1", "  Nova@Teste.com ");

      expect(JSON.parse(mock.history.post[0].data)).toEqual({ email: "Nova@Teste.com" });
      expect(r.outcome).toBe("WAITING_ACCOUNT");
      expect(r.emailInvitation?.id).toBe("inv-1");
    });

    it("inviteByEmail rejeita em 422 (e-mail invalido)", async () => {
      mock
        .onPost("/establishment/estab-uuid-1/email-invitations")
        .reply(422, { code: "VALIDATION_ERROR" });

      await expect(
        useEstablishmentStore.getState().inviteByEmail("estab-uuid-1", "x")
      ).rejects.toThrow();
    });

    it("fetchEmailInvitations: GET dos que esperam conta; sem array vira lista vazia", async () => {
      mock.onGet("/establishment/estab-uuid-1/email-invitations").replyOnce(200, [CONVITE]);
      expect(
        await useEstablishmentStore.getState().fetchEmailInvitations("estab-uuid-1")
      ).toEqual([CONVITE]);

      mock.onGet("/establishment/estab-uuid-1/email-invitations").replyOnce(200, null);
      expect(
        await useEstablishmentStore.getState().fetchEmailInvitations("estab-uuid-1")
      ).toEqual([]);
    });

    it("cancelEmailInvitation: DELETE /email-invitations/{id}", async () => {
      mock.onDelete("/email-invitations/inv-1").reply(200, { ...CONVITE, status: "CANCELLED" });

      await useEstablishmentStore.getState().cancelEmailInvitation("inv-1");

      expect(mock.history.delete[0].url).toBe("/email-invitations/inv-1");
    });
  });

  describe("fetchEstablishmentById", () => {
    it("manda ?list_position=N quando a loja veio da lista (DEC-176) e nada quando nao", async () => {
      mock.onGet("/establishment/id/e9").reply(200, { id: "e9", name: "X" });

      await useEstablishmentStore.getState().fetchEstablishmentById("e9", 4);
      await useEstablishmentStore.getState().fetchEstablishmentById("e9");

      expect(mock.history.get[0].params).toEqual({ list_position: 4 });
      expect(mock.history.get[1].params).toBeUndefined();
    });

    it("calls GET /establishment/id/{id} and returns normalized detail", async () => {
      mock.onGet("/establishment/id/estab-uuid-1").reply(200, {
        id: "estab-uuid-1",
        name: "Barbearia Teste",
        serviceType: "BARBER",
        openStatus: "OPEN",
        urlImage: "https://img/x.png",
        phone: "11999998888",
        instagram: "@barbearia",
        openingTime: "09:00Z",
        closingTime: "18:00Z",
        address: {
          street: "Rua A",
          number: "10",
          complement: "sala 2",
          neighborhood: "Centro",
          city: "Sao Paulo",
          state: "SP",
          zipCode: "01000-000",
        },
      });

      const detail = await useEstablishmentStore
        .getState()
        .fetchEstablishmentById("estab-uuid-1");

      expect(mock.history.get[0].url).toBe("/establishment/id/estab-uuid-1");
      expect(detail).toEqual({
        id: "estab-uuid-1",
        name: "Barbearia Teste",
        service_type: "BARBER",
        open_status: "OPEN",
        url_image: "https://img/x.png",
        phone: "11999998888",
        instagram: "@barbearia",
        opening_time: "09:00Z",
        closing_time: "18:00Z",
        address: {
          street: "Rua A",
          number: "10",
          complement: "sala 2",
          neighborhood: "Centro",
          city: "Sao Paulo",
          state: "SP",
          zipCode: "01000-000",
        },
      });
    });

    it("defaults missing optional fields and absent address to null", async () => {
      mock.onGet("/establishment/id/estab-uuid-2").reply(200, {
        id: "estab-uuid-2",
        name: "Sem Detalhes",
        service_type: "BARBER",
        open_status: "CLOSED",
      });

      const detail = await useEstablishmentStore
        .getState()
        .fetchEstablishmentById("estab-uuid-2");

      expect(detail.url_image).toBeNull();
      expect(detail.phone).toBeNull();
      expect(detail.instagram).toBeNull();
      expect(detail.opening_time).toBeNull();
      expect(detail.address).toBeNull();
    });
  });

  describe("updateAddress", () => {
    it("PATCH /establishments/{id}/addresses/{addressId} so com o que mudou", async () => {
      mock
        .onPatch("/establishments/estab-uuid-1/addresses/addr-1")
        .reply(200, { addressId: "addr-1", locationStatus: "LOCATED" });

      const out = await useEstablishmentStore
        .getState()
        .updateAddress("estab-uuid-1", "addr-1", { latitude: -23.5613, longitude: -46.6565 });

      expect(JSON.parse(mock.history.patch[0].data)).toEqual({ latitude: -23.5613, longitude: -46.6565 });
      expect(out).toMatchObject({ locationStatus: "LOCATED" });
    });
  });

  describe("addAddress", () => {
    it("POST /establishments/{id}/addresses e retorna o endereço criado", async () => {
      const addr = {
        street: "Rua A",
        number: "10",
        neighborhood: "Centro",
        city: "Sao Paulo",
        state: "SP",
        zipCode: "01001000",
      };
      mock
        .onPost("/establishments/estab-uuid-1/addresses")
        .reply(201, { id: "addr-1", ...addr });

      const out = await useEstablishmentStore
        .getState()
        .addAddress("estab-uuid-1", addr as any);

      expect(mock.history.post[0].url).toBe("/establishments/estab-uuid-1/addresses");
      expect(JSON.parse(mock.history.post[0].data)).toEqual(addr);
      expect(out).toMatchObject({ id: "addr-1", neighborhood: "Centro" });
    });

    it("com 'Usar minha localizacao', a coordenada vai junto (build 1.4.0)", async () => {
      mock.onPost("/establishments/estab-uuid-1/addresses").reply(201, { id: "addr-2" });
      await useEstablishmentStore.getState().addAddress("estab-uuid-1", {
        street: "Rua A",
        number: "10",
        neighborhood: "Centro",
        city: "Sao Paulo",
        state: "SP",
        zipCode: "01001000",
        latitude: -23.5613,
        longitude: -46.6565,
      });
      expect(JSON.parse(mock.history.post[0].data)).toMatchObject({ latitude: -23.5613, longitude: -46.6565 });
    });
  });

  describe("restoreEstablishment", () => {
    it("restaura do SecureStore quando ha valor salvo", async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
        JSON.stringify(ESTABLISHMENT_RESPONSE)
      );

      await useEstablishmentStore.getState().restoreEstablishment();

      expect(SecureStore.getItemAsync).toHaveBeenCalledWith("vupth_establishment");
      expect(useEstablishmentStore.getState().establishment?.id).toBe("estab-uuid-1");
    });

    it("não altera o estado quando não há valor salvo", async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);

      await useEstablishmentStore.getState().restoreEstablishment();

      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });
  });

  describe("reset", () => {
    it("limpa o estado e apaga o SecureStore", () => {
      useEstablishmentStore.setState({ establishment: ESTABLISHMENT_RESPONSE as any });

      useEstablishmentStore.getState().reset();

      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("vupth_establishment");
      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });
  });

  // desativar-conta (c0f5b17, item 5): o dono apaga a loja com a senha. A loja
  // vira "Loja removida" no backend; aqui ela sai do aparelho.
  describe("deleteEstablishment", () => {
    it("DELETE /establishment/{id} com a senha no corpo e a loja sai do aparelho", async () => {
      mock.onDelete("/establishment/estab-uuid-1").reply(204);
      useEstablishmentStore.setState({ establishment: { id: "estab-uuid-1" } as any });

      await useEstablishmentStore.getState().deleteEstablishment("estab-uuid-1", "minha-senha");

      const req = mock.history.delete.find((r) => r.url === "/establishment/estab-uuid-1")!;
      expect(JSON.parse(req.data)).toEqual({ current_password: "minha-senha" });
      expect(useEstablishmentStore.getState().establishment).toBeNull();
    });

    it("loja com fila (409): propaga e a loja continua no aparelho", async () => {
      mock.onDelete("/establishment/estab-uuid-1").reply(409, { code: "ESTABLISHMENT_HAS_ACTIVE_QUEUE" });
      useEstablishmentStore.setState({ establishment: { id: "estab-uuid-1" } as any });

      await expect(
        useEstablishmentStore.getState().deleteEstablishment("estab-uuid-1", "s")
      ).rejects.toBeTruthy();
      expect(useEstablishmentStore.getState().establishment).not.toBeNull();
    });
  });

  // cobertura-98 (Andre, 08/10): os normalizadores aceitam camelCase e campos
  // ausentes; os parametros opcionais nao vao vazios.
  describe("normalizacao e parametros opcionais", () => {
    it("fetchMine em camelCase, com o endereco em snake e sem os opcionais", async () => {
      mock.onGet("/establishment/mine").reply(200, [
        {
          id: "e1",
          name: "Loja",
          serviceType: "BARBER",
          openStatus: "OPEN",
          ownerId: "o1",
          urlImage: "http://x/f.png",
          address: { zip_code: "01000-000", locationStatus: "OK", addressId: "a1" },
        },
      ]);
      await useEstablishmentStore.getState().fetchMine();
      const e = useEstablishmentStore.getState().establishment!;
      expect(e.service_type).toBe("BARBER");
      expect(e.open_status).toBe("OPEN");
      expect(e.owner_id).toBe("o1");
      expect(e.status).toBe("ACTIVE");
      expect(e.address).toMatchObject({ zipCode: "01000-000", street: null, locationStatus: "OK", addressId: "a1" });
    });

    it("fetchMine sem nada ja e o padrao", async () => {
      mock.onGet("/establishment/mine").reply(200, [{ id: "e2", name: "L" }]);
      await useEstablishmentStore.getState().fetchMine();
      const e = useEstablishmentStore.getState().establishment!;
      expect(e.service_type).toBe("");
      expect(e.open_status).toBe("CLOSED");
      expect(e.owner_id).toBe("");
      expect(e.address).toBeNull();
    });

    it("o detalhe tambem aceita camelCase e ausentes", async () => {
      mock.onGet("/establishment/id/e1").replyOnce(200, { id: "e1", name: "L", serviceType: "NAIL", openStatus: "OPEN", urlImage: "u" });
      const d = await useEstablishmentStore.getState().fetchEstablishmentById("e1");
      expect(d.service_type).toBe("NAIL");
      expect(d.open_status).toBe("OPEN");
      expect(d.url_image).toBe("u");
      mock.onGet("/establishment/id/e2").replyOnce(200, { id: "e2", name: "L" });
      const d2 = await useEstablishmentStore.getState().fetchEstablishmentById("e2");
      expect(d2.service_type).toBe("");
      expect(d2.url_image).toBeNull();
    });

    it("addServiceItem sem tempo nao manda estimatedMinutes", async () => {
      mock.onPost("/establishment/e1/service-items").reply(201, { id: "s1" });
      await useEstablishmentStore.getState().addServiceItem("e1", "BARBER", "Corte", { price: 31.9 } as any);
      expect(JSON.parse(mock.history.post[0].data)).not.toHaveProperty("estimatedMinutes");
    });

    it("searchProfessionals so com a especialidade; fetchReport sem datas", async () => {
      mock.onGet("/professional").reply(200, []);
      await useEstablishmentStore.getState().searchProfessionals(undefined, " BARBER ");
      expect(mock.history.get[0].params).toEqual({ specialty: "BARBER" });
      mock.onGet("/establishment/e1/reports").reply(200, {});
      await useEstablishmentStore.getState().fetchReport("e1");
      expect(mock.history.get[1].params).toEqual({});
    });

    it("updateGeneralInfos sem loja no aparelho usa so a resposta", async () => {
      useEstablishmentStore.setState({ establishment: null });
      mock.onPatch("/establishment/e1/general-infos").reply(200, { id: "e1", name: "Nova" });
      await useEstablishmentStore.getState().updateGeneralInfos("e1", { name: "Nova" } as any);
      expect(useEstablishmentStore.getState().establishment?.name).toBe("Nova");
    });
  });
});
