export const helperKeys = {
  all: ['helpers'] as const,
  origin: ['helpers', 'origin'] as const,
  nearby: (search: object) => ['helpers', 'nearby', search] as const,
  detail: (helperId: string) => ['helpers', 'detail', helperId] as const,
  favorites: ['helpers', 'favorites'] as const,
} as const;
