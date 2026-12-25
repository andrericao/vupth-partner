import { renderHook } from "@testing-library/react-native";
import { router } from "expo-router";
import { useAbaDeTroca } from "../useAbaDeTroca";
import { useAuthStore } from "@store/auth.store";

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const com = (roles: string[]) => useAuthStore.setState({ user: { roles } as never });

describe("useAbaDeTroca (DEC-516)", () => {
  it.each([
    ["dono", "Trocar para o perfil de profissional", "/(professional)/queue"],
    ["profissional", "Trocar para o perfil de proprietário", "/(owner)/dashboard"],
  ] as const)("em %s, o toque nao abre a aba: troca de perfil", (perfil, acessivel, rota) => {
    com(["OWNER", "PROFESSIONAL"]);
    const { result } = renderHook(() => useAbaDeTroca(perfil, 12));
    expect(result.current.doisPerfis).toBe(true);
    expect(result.current.aba.options).toMatchObject({ title: "Trocar perfil", tabBarAccessibilityLabel: acessivel });
    const preventDefault = jest.fn();
    result.current.aba.listeners.tabPress({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith(rota);
  });

  it.each([["OWNER"], ["PROFESSIONAL"]])("so com %s, a aba nao existe", (papel) => {
    com([papel]);
    const { result } = renderHook(() => useAbaDeTroca("dono", 12));
    expect(result.current.doisPerfis).toBe(false);
    expect(result.current.aba.options).toEqual({ href: null });
  });
});
