// Os testes rodam com o "celular" em Brasilia, no PC e no CI (que e UTC). Sem isto, a hora de uma
// loja em Brasilia sairia "10:00 (horário da loja) · 13:00 no seu celular" so no CI (DEC-519).
module.exports = async () => {
  process.env.TZ = "America/Sao_Paulo";
};
