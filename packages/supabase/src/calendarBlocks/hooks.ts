import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getSupabaseClient } from '../client/createClient';
import { calendarBlockKeys } from './keys';
import {
  createCalendarBlock,
  deleteCalendarBlock,
  fetchOwnCalendarBlocks,
  type CalendarBlock,
  type CreateCalendarBlockInput,
} from './queries';

export function useOwnCalendarBlocks(): UseQueryResult<CalendarBlock[], Error> {
  const client = getSupabaseClient();
  return useQuery({
    queryKey: calendarBlockKeys.own,
    queryFn: () => fetchOwnCalendarBlocks(client),
  });
}

export function useCreateCalendarBlock() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCalendarBlockInput) => createCalendarBlock(client, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: calendarBlockKeys.all });
    },
  });
}

export function useDeleteCalendarBlock() {
  const client = getSupabaseClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCalendarBlock(client, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: calendarBlockKeys.all });
    },
  });
}
