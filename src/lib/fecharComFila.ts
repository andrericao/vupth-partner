// mensagem-fechar-loja-com-fila (Andre, 01/12): ao tentar fechar a loja com cliente
// na fila ou em atendimento (409 ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES), a frase e esta.
// O mapa de erros (src/lib/api.ts) e o aviso do painel usam a MESMA constante.
export const MENSAGEM_FECHAR_COM_FILA = "Não é possível fechar o estabelecimento com clientes na fila.";

// frase-fora-com-fila (DEC-290, Andre 02/12): o profissional que tenta ficar "Fora"
// com clientes na fila (409 PROFESSIONAL_HAS_ACTIVE_ATTENDANCES), no mesmo tom.
export const MENSAGEM_FORA_COM_FILA = "Não é possível ficar indisponível com clientes na fila.";
