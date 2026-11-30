import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { helperKeys } from '../helpers/keys';
import { blockKeys } from './keys';
import { blockUser, fetchBlockedUsers, fetchBlockStatus, unblockUser } from './queries';

export function useBlockedUsers() {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: blockKeys.list,
    queryFn: () => fetchBlockedUsers(client),
  });
}

export function useBlockStatus(userId: string | undefined) {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: blockKeys.status(userId ?? 'unknown'),
    queryFn: () => {
      if (userId === undefined) throw new Error('userId is required');
      return fetchBlockStatus(client, userId);
    },
    enabled: userId !== undefined,
  });
}

function useInvalidateBlocks() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: blockKeys.all });
    // Blocked profiles disappear from helper search and favorites.
    void queryClient.invalidateQueries({ queryKey: helperKeys.all });
  };
}

export function useBlockUser() {
  const client = getSupabaseClient();
  const invalidate = useInvalidateBlocks();
  return useMutation({
    mutationFn: (userId: string) => blockUser(client, userId),
    onSuccess: invalidate,
  });
}

export function useUnblockUser() {
  const client = getSupabaseClient();
  const invalidate = useInvalidateBlocks();
  return useMutation({
    mutationFn: (userId: string) => unblockUser(client, userId),
    onSuccess: invalidate,
  });
}
