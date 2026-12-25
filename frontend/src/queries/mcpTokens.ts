import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMcpTokens, revokeMcpToken } from '../api/mcpTokensApi'

/** The user id is part of the key: the cache outlives a logout, and tokens are personal. */
export const mcpTokenKeys = {
  all: ['mcp-tokens'] as const,
  list: (userId: number | undefined) => [...mcpTokenKeys.all, userId] as const,
}

export function useMcpTokens(userId: number | undefined) {
  return useQuery({
    queryKey: mcpTokenKeys.list(userId),
    queryFn: getMcpTokens,
    enabled: userId !== undefined,
  })
}

/**
 * There is no matching hook for creating a token on purpose: useMutation would keep the response,
 * and with it the raw token, in the TanStack Query mutation cache.
 */
export function useRevokeMcpToken() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => revokeMcpToken(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: mcpTokenKeys.all }),
  })
}
