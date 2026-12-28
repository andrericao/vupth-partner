import type { EstablishmentWithProfessionals } from "@lib/types";

// foto-do-cliente-no-card (DEC-218/220, Backend 0f12cfc2): o campo `client_photo_url` vem so do GET
// de professionals-with-queue (para o profissional da fila e o dono). O WebSocket NUNCA leva a foto:
// o snapshot dele substitui o cache e apagaria as fotos ja buscadas. Aqui as fotos do cache anterior
// voltam para o snapshot, por id do atendimento; atendimento que ainda nao se viu pede um GET.

type Fotos = Map<string, string | null>;

function itens(loja: EstablishmentWithProfessionals | undefined) {
  return (loja?.professionals ?? []).flatMap((p) => [
    ...(p.current_attendance ? [p.current_attendance] : []),
    ...(p.waiting_list ?? []),
    ...(p.processing_list ?? []),
    ...(p.paused_attendance ? [p.paused_attendance] : []),
  ]);
}

/** id do atendimento -> foto (null quando o cliente nao tem foto). */
export function fotosDoCache(loja: EstablishmentWithProfessionals | undefined): Fotos {
  const mapa: Fotos = new Map();
  for (const a of itens(loja)) mapa.set(a.id, a.client_photo_url ?? null);
  return mapa;
}

/** O snapshot do socket com as fotos que o cache ja tinha; `precisaDoGet` = ha atendimento novo. */
export function comAsFotosDoCache(
  snapshot: EstablishmentWithProfessionals,
  anterior: EstablishmentWithProfessionals | undefined
): { snapshot: EstablishmentWithProfessionals; precisaDoGet: boolean } {
  const fotos = fotosDoCache(anterior);
  let precisaDoGet = false;
  const comFoto = <T extends { id: string; client_photo_url?: string | null }>(a: T): T => {
    if (!fotos.has(a.id)) {
      precisaDoGet = true;
      return a;
    }
    return { ...a, client_photo_url: a.client_photo_url ?? fotos.get(a.id) ?? null };
  };
  return {
    snapshot: {
      ...snapshot,
      professionals: (snapshot.professionals ?? []).map((p) => ({
        ...p,
        current_attendance: p.current_attendance ? comFoto(p.current_attendance) : p.current_attendance,
        waiting_list: (p.waiting_list ?? []).map(comFoto),
        ...(p.processing_list ? { processing_list: p.processing_list.map(comFoto) } : {}),
        ...(p.paused_attendance ? { paused_attendance: comFoto(p.paused_attendance) } : {}),
      })),
    },
    precisaDoGet,
  };
}
