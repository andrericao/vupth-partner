export type AttendanceStatus =
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "PAUSED"
  /** deixar-agindo (DEC-539): o produto age; o profissional está livre. */
  | "PROCESSING"
  | "FINISHED"
  | "CANCELLED"
  // A LOJA tirou o cliente da fila (backend, 18/09) — CANCELLED ficou so para o
  // cliente que desistiu. Ver src/lib/statusAtendimento.ts.
  | "REMOVED"
  | "LATE";

export type AttendanceServiceItem = {
  id: string;
  customName: string;
  estimatedMinutes: number;
};

// C2 "solicitar corte" (backend BUG5 C2). Entidade PROPRIA — nunca aparece em
// read-model de fila. O profissional dono decide o pedido PENDING (accept ->
// nasce Attendance SCHEDULED na cauda; refuse -> descartado). Ver HANDOFF_BACKEND.
export type CutRequestStatus = "PENDING" | "ACCEPTED" | "REFUSED" | "EXPIRED";

/**
 * Envelope do WS pessoal `/user/queue/notifications` (PRD_BACKEND 18b).
 * `cutRequestId` e campo proprio desde o desbloqueio do C2 (2026-07-22): vem
 * preenchido em todos os eventos CUT_* (no CUT_ACCEPTED junto do attendanceId
 * do atendimento gerado) e null nos demais.
 */
export type QueueNotification = {
  type: string;
  attendanceId?: string | null;
  establishmentId?: string | null;
  cutRequestId?: string | null;
  // Auto-fechamento (BUG1 / S1 fatia 5): no evento CLOSING_PROMPT vem o fim da
  // carencia de 15min (ISO) para o countdown server-authoritative do prompt.
  graceUntil?: string | null;
  message?: string | null;
  timestamp?: string | null;
};

export type CutRequestResponse = {
  id: string;
  status: CutRequestStatus;
  professional_id: string;
  establishment_id: string;
  client_id: string;
  /**
   * Nice-to-have pedido ao backend (2026-07-22): o response ainda NAO traz o
   * nome. Campo opcional de proposito — quando eles adicionarem, o card passa
   * a mostrar o nome sem nenhuma mudanca no front (fallback: "Cliente").
   */
  client_name?: string | null;
  service_item_ids: string[];
  /** null = pedido para outro dia, sem o prazo de 5 min (DEC-27, Backend d8039b5). */
  expires_at: string | null;
  created_at: string;
  resulting_attendance_id: string | null;
  /** Quando o cliente quer (S26, 36c4359); null = assim que abrir. So informa. */
  desired_time?: string | null;
  /** O fuso da loja (DEC-519), ex. "America/Manaus". Ausente = Brasilia. */
  time_zone?: string | null;
  /** solicitar-agendamento (Backend 651514f): o dia pedido esta fechado na agenda; o dot vai nesses itens. */
  agenda_requested?: boolean;
};

export type AttendanceInQueue = {
  id: string;
  establishmentId: string;
  establishmentName: string;
  professionalId: string;
  professionalName: string;
  clientId: string;
  clientName: string;
  services: AttendanceServiceItem[];
  status: AttendanceStatus;
  totalValue: number;
  scheduledTime: string;
  estimatedMinutes: number;
  durationInMinutes: number | null;
  /** foto-do-cliente-no-card (DEC-218/220, Backend 0f12cfc2): URL publica; so vem do GET para o profissional da fila e o dono; nunca no WebSocket. */
  client_photo_url?: string | null;
  /** codigo-de-inicio (DEC-303/313): false = convidado ou agendado pelo nome; o Iniciar pula o codigo. */
  has_app?: boolean | null;
  /** O horário que o cliente escolheu; nulo em quem entrou na fila. */
  targetTime?: string | null;
  /** O início e o total pausado do atendimento, quando o servidor os manda na fila. */
  startTime?: string | null;
  pausedTimeMinutes?: number | null;
  /** deixar-agindo (DEC-539): só vem quando o serviço tem tempo agindo. As horas, só enquanto age. */
  processing?: {
    application_minutes: number;
    started_at?: string | null;
    ends_at?: string | null;
    review_count: number;
    /** A parte final, que ocupa o profissional (DEC-555); ausente ou 0 = sem acabamento. */
    finishing_minutes?: number | null;
    /** Quanto a aplicação levou, com as segundas demãos; vem agindo e no acabamento (DEC-567). */
    application_spent_minutes?: number | null;
    /** Quanto o produto agiu; vem no acabamento. */
    processing_spent_minutes?: number | null;
    /** Em que parte do ciclo está. */
    stage?: "APPLYING" | "PROCESSING" | "REVIEWING" | "FINISHING" | null;
  } | null;
};

export type AttendanceInProgress = AttendanceInQueue & {
  startTime: string;
  elapsedMinutes: number;
  pausedTimeMinutes: number;
  totalElapsedMinutes: number;
  remainingMinutes: number;
  isPaused: boolean;
};

export type ProfessionalWithQueue = {
  id: string;
  name: string;
  specialty: string;
  is_available: boolean;
  current_attendance: AttendanceInQueue | null;
  waiting_list: AttendanceInQueue[];
  /** deixar-agindo: quem termina de agir primeiro em cima. Ausente em backend antigo. */
  processing_list?: AttendanceInQueue[] | null;
  /** Só durante uma revisão: quem ela pausou. */
  paused_attendance?: AttendanceInQueue | null;
  queue_count: number;
  estimated_wait_minutes: number;
  // Avaliacao agregada (backend popula em professionals-with-queue, #6). Opcional
  // por seguranca; o front so exibe quando ha avaliacoes (ver src/lib/rating.ts).
  rating_average?: number | null;
  rating_count?: number | null;
  /** Foto de perfil (S22, 46f1f74). Nula sem foto. */
  profile_image_url?: string | null;
};

export type EstablishmentWithProfessionals = {
  id: string;
  name: string;
  url_image: string | null;
  services: string[];
  owner_id: string;
  /** Chave MANUAL persistida (OPEN/CLOSED/TEMPORARILY_CLOSED) — o que o toggle escreve. */
  open_status: string;
  /** O fuso da loja (DEC-519), ex. "America/Manaus". Ausente = Brasilia. */
  time_zone?: string | null;
  /**
   * "Aberto agora" EFETIVO (backend BUG5 parte B): `open_status == OPEN` **E**
   * horario atual dentro de `[opening_time, closing_time)`. Read-only, derivado.
   * E o que o CLIENTE enxerga e o que o gate de entrada (409
   * ESTABLISHMENT_NOT_OPEN) usa — por isso o partner nao pode dizer "aberta"
   * so pelo `open_status`. Opcional por seguranca (deploy antigo do backend).
   */
  is_open?: boolean | null;
  total_in_queue: number;
  available_professionals: number;
  /**
   * O cadastro do ESTABELECIMENTO tem pendencia? (pedido ao backend, 10/09.)
   *
   * O profissional pode ter o proprio cadastro 100% e mesmo assim nao aparecer
   * para os clientes, porque falta algo na loja — e hoje ele nao tem como
   * saber: este snapshot traz nome, aberto/fechado e a lista de profissionais,
   * nada sobre endereco, horario ou cadastro.
   *
   * Decisao do Andre: NAO precisa dizer O QUE falta, basta a flag. Opcional
   * ate o backend entregar — enquanto vier `undefined`, o app nao afirma nada,
   * que e melhor do que afirmar errado.
   */
  establishment_pending?: boolean | null;
  professionals: ProfessionalWithQueue[];
};

export type QueueResponse = {
  professionalId: string;
  professionalName: string;
  establishmentId: string;
  establishmentName: string;
  size: number;
  attendancesInQueue: AttendanceInQueue[];
  totalEstimatedMinutes: number;
  totalElapsedMinutes: number;
  totalRemainingMinutes: number;
  inAttendance: AttendanceInProgress | null;
};

export type AttendanceHistoryItem = {
  id: string;
  establishmentId: string;
  establishmentName: string;
  professionalId: string;
  professionalName: string;
  clientId: string | null;
  clientName: string;
  services: AttendanceServiceItem[];
  status: AttendanceStatus;
  totalValue: number;
  scheduledTime: string;
  /** O fuso da loja (DEC-519), ex. "America/Manaus". Ausente = Brasilia. */
  time_zone?: string | null;
  startTime: string | null;
  endTime: string | null;
  durationInMinutes: number | null;
  /** pagamento-pix (contrato 2a2b0ec): null nos antigos, cancelados e retirados. */
  payment_status?: "PENDING" | "AWAITING_CONFIRMATION" | "PAID" | null;
  /** relatorio-sem-multa (Backend 317c29c): por que o atendimento nao aconteceu. */
  not_realized_reason?: "CLIENT_CANCELLED" | "PROFESSIONAL_REMOVED" | "REMOVED_FOR_LATENESS" | null;
  /** Corte concluido com observacao de atraso do cliente. */
  late_arrival?: boolean | null;
  /** tres-faltas-pagar-adiantado (Backend 5d04760): cliente com 3 faltas/saidas em 90 dias. */
  prepay_required?: boolean | null;
};
