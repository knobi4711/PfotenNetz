export const blockKeys = {
  all: ['user-blocks'] as const,
  list: ['user-blocks', 'list'] as const,
  status: (userId: string) => ['user-blocks', 'status', userId] as const,
};
