// mensagem-fechar-loja-com-fila (Andre, 01/12): ao tentar fechar a loja com cliente
// na fila ou em atendimento (409 ESTABLISHMENT_HAS_ACTIVE_ATTENDANCES), a frase e esta.
// O mapa de erros (src/lib/api.ts) e o aviso do painel usam a MESMA constante.
export const MENSAGEM_FECHAR_COM_FILA = "Não é possível fechar o estabelecimento com clientes na fila.";
