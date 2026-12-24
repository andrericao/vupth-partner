import { useAuthStore } from "@store/auth.store";
import { useFs } from "@store/fonte.store";
import { trocarDePerfil } from "@store/trocaDePerfil.store";
import { NOME_DO_PERFIL, TROCA, temOsDoisPerfis, type Perfil } from "@lib/perfilAtual";
import { TabBarIcon } from "@components/TabBarIcon";
import { useTema } from "@hooks/useTema";

/**
 * O botao "Trocar perfil" do rodape (DEC-516), igual nos dois layouts. E uma aba que nunca abre: o
 * toque e interceptado e troca de perfil. `href: null` a esconde de quem tem um papel so.
 */
export function useAbaDeTroca(perfil: Perfil, tamanhoDoRotulo: number) {
  const { cores } = useTema();
  const fs = useFs();
  const doisPerfis = temOsDoisPerfis(useAuthStore((s) => s.user?.roles));

  const aba = {
    options: doisPerfis
      ? {
          title: "Trocar perfil",
          tabBarButtonTestID: "trocar-de-perfil",
          tabBarAccessibilityLabel: `Trocar para o perfil de ${NOME_DO_PERFIL[TROCA[perfil].para]}`,
          // E acao, nao lugar: texto mais forte que o das abas inativas, sem a pilula de ativa.
          tabBarLabelStyle: {
            fontFamily: "Inter_700Bold",
            fontSize: fs(tamanhoDoRotulo),
            lineHeight: fs(tamanhoDoRotulo) + 4,
            color: cores.textPrimary,
          },
          tabBarIcon: () => <TabBarIcon name="switch" focused={false} cor={cores.textPrimary} />,
        }
      : { href: null },
    listeners: {
      tabPress: (e: { preventDefault: () => void }) => {
        e.preventDefault();
        trocarDePerfil(perfil);
      },
    },
  };
  return { doisPerfis, aba };
}
