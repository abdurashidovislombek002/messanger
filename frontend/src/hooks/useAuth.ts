import { useMutation, useQuery } from "@tanstack/react-query";
import { getConfig, getMe, login, logout, register, type ApiError } from "../lib/api";
import { queryClient, queryKeys } from "../lib/queryClient";
import { connectSocket } from "../lib/socket";
import { useAuthStore } from "../store/auth";

export function useAuth() {
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.logout);
  const refreshToken = useAuthStore((state) => state.refreshToken);

  const loginMutation = useMutation({
    mutationFn: login,
    onSuccess: setSession
  });

  const registerMutation = useMutation({
    mutationFn: register,
    onSuccess: setSession
  });

  const logoutMutation = useMutation({
    mutationFn: () => logout(refreshToken ?? ""),
    onSettled: () => {
      clearSession();
      queryClient.clear();
      connectSocket(null);
    }
  });

  return {
    login: loginMutation.mutate,
    register: registerMutation.mutate,
    logout: logoutMutation.mutate,
    isPending: loginMutation.isPending || registerMutation.isPending || logoutMutation.isPending,
    error: (loginMutation.error ?? registerMutation.error) as ApiError | null
  };
}

export function useCurrentUser(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: getMe,
    enabled
  });
}

export function useConfig() {
  return useQuery({
    queryKey: queryKeys.config,
    queryFn: getConfig,
    staleTime: Infinity
  });
}
