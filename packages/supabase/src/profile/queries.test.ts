import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { resolveProfilePhotoUrl, resolveProfilePhotoUrls, uploadOwnAvatar } from './queries';

function clientWithStubs(options: {
  userId: string | null;
  signedUrl?: string | null;
  /** Paths that `createSignedUrls` (plural) cannot sign. */
  unsignablePaths?: string[];
}) {
  const uploads: { bucket: string; path: string; options: unknown }[] = [];
  const updates: unknown[] = [];
  const signedRequests: { bucket: string; path: string }[] = [];
  const batchRequests: { bucket: string; paths: string[]; expiresIn: number }[] = [];
  const unsignable = new Set(options.unsignablePaths ?? []);

  const builder = {
    select: () => builder,
    eq: () => builder,
    single: () =>
      Promise.resolve({
        data: { id: options.userId, avatar_url: `${options.userId}/avatar.jpg` },
        error: null,
      }),
    update: (values: unknown) => {
      updates.push(values);
      return builder;
    },
  };

  const client = {
    auth: {
      getUser: () =>
        Promise.resolve({
          data: { user: options.userId === null ? null : { id: options.userId } },
        }),
    },
    from: () => builder,
    storage: {
      from: (bucket: string) => ({
        upload: (path: string, _file: ArrayBuffer, uploadOptions: unknown) => {
          uploads.push({ bucket, path, options: uploadOptions });
          return Promise.resolve({ data: { path }, error: null });
        },
        createSignedUrl: (path: string, _expiresIn: number) => {
          signedRequests.push({ bucket, path });
          return Promise.resolve(
            options.signedUrl
              ? { data: { signedUrl: options.signedUrl }, error: null }
              : { data: null, error: { message: 'Object not found' } }
          );
        },
        createSignedUrls: (paths: string[], expiresIn: number) => {
          batchRequests.push({ bucket, paths, expiresIn });
          return Promise.resolve({
            data: paths.map((path) => ({
              path,
              signedUrl: unsignable.has(path)
                ? null
                : `https://cdn.test/signed/${path}?exp=${expiresIn}`,
              error: unsignable.has(path) ? 'Object not found' : null,
            })),
            error: null,
          });
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://cdn.test/${bucket}/${path}` },
        }),
      }),
    },
  } as unknown as SupabaseClient<Database>;

  return { client, uploads, updates, signedRequests, batchRequests };
}

describe('uploadOwnAvatar', () => {
  it('uploads into the private profile-photos bucket and stores the path', async () => {
    const { client, uploads, updates } = clientWithStubs({ userId: 'user-1' });

    await uploadOwnAvatar(client, new ArrayBuffer(4), 'image/png');

    expect(uploads).toEqual([
      {
        bucket: 'profile-photos',
        path: 'user-1/avatar.jpg',
        options: { contentType: 'image/png', upsert: true },
      },
    ]);
    expect(updates).toEqual([
      { avatar_url: 'user-1/avatar.jpg', avatar_updated_at: expect.any(String) },
    ]);
  });

  it('rejects uploads without a session', async () => {
    const { client } = clientWithStubs({ userId: null });

    await expect(uploadOwnAvatar(client, new ArrayBuffer(4))).rejects.toThrow('Not authenticated');
  });
});

describe('resolveProfilePhotoUrl', () => {
  it('returns a signed URL from the profile-photos bucket', async () => {
    const { client, signedRequests } = clientWithStubs({
      userId: 'user-1',
      signedUrl: 'https://cdn.test/signed/avatar.jpg',
    });

    await expect(resolveProfilePhotoUrl(client, 'user-1/avatar.jpg')).resolves.toBe(
      'https://cdn.test/signed/avatar.jpg'
    );
    expect(signedRequests).toEqual([{ bucket: 'profile-photos', path: 'user-1/avatar.jpg' }]);
  });

  it('falls back to the legacy public avatars bucket', async () => {
    const { client, signedRequests } = clientWithStubs({ userId: 'user-1', signedUrl: null });

    await expect(resolveProfilePhotoUrl(client, 'user-1/avatar.jpg')).resolves.toBe(
      'https://cdn.test/avatars/user-1/avatar.jpg'
    );
    expect(signedRequests).toHaveLength(1);
  });

  it('returns null without a stored path', async () => {
    const { client, signedRequests } = clientWithStubs({ userId: 'user-1' });

    await expect(resolveProfilePhotoUrl(client, null)).resolves.toBeNull();
    await expect(resolveProfilePhotoUrl(client, '')).resolves.toBeNull();
    expect(signedRequests).toEqual([]);
  });
});

describe('resolveProfilePhotoUrls', () => {
  it('signs all paths in one request and deduplicates them', async () => {
    const { client, batchRequests } = clientWithStubs({ userId: 'user-1' });

    const urls = await resolveProfilePhotoUrls(client, [
      { path: 'user-1/avatar.jpg' },
      { path: 'user-2/avatar.jpg' },
      { path: 'user-1/avatar.jpg' },
      { path: null },
      { path: '' },
    ]);

    expect(batchRequests).toHaveLength(1);
    expect(batchRequests[0]?.bucket).toBe('profile-photos');
    expect(batchRequests[0]?.paths).toEqual(['user-1/avatar.jpg', 'user-2/avatar.jpg']);
    expect(urls['user-1/avatar.jpg']).toContain('https://cdn.test/signed/user-1/avatar.jpg');
    expect(urls['user-2/avatar.jpg']).toContain('https://cdn.test/signed/user-2/avatar.jpg');
    expect(Object.keys(urls)).toHaveLength(2);
  });

  it('keeps the signed URL stable within the same expiry window', async () => {
    const { client } = clientWithStubs({ userId: 'user-1' });

    const first = await resolveProfilePhotoUrls(client, [{ path: 'user-1/avatar.jpg' }]);
    const second = await resolveProfilePhotoUrls(client, [{ path: 'user-1/avatar.jpg' }]);

    expect(first).toEqual(second);
  });

  it('changes the URL when the photo version changes', async () => {
    const { client } = clientWithStubs({ userId: 'user-1' });

    const before = await resolveProfilePhotoUrls(client, [
      { path: 'user-1/avatar.jpg', version: '2026-12-07T12:41:00Z' },
    ]);
    const after = await resolveProfilePhotoUrls(client, [
      { path: 'user-1/avatar.jpg', version: '2026-12-07T17:57:00Z' },
    ]);

    expect(before['user-1/avatar.jpg']).not.toBe(after['user-1/avatar.jpg']);
    expect(after['user-1/avatar.jpg']).toContain('v=2026-12-07T17%3A57%3A00Z');
  });

  it('falls back to the legacy public bucket for paths that cannot be signed', async () => {
    const { client } = clientWithStubs({
      userId: 'user-1',
      unsignablePaths: ['gone/avatar.jpg'],
    });

    const urls = await resolveProfilePhotoUrls(client, [
      { path: 'gone/avatar.jpg' },
      { path: 'user-1/avatar.jpg' },
    ]);

    expect(urls['gone/avatar.jpg']).toBe('https://cdn.test/avatars/gone/avatar.jpg');
    expect(urls['user-1/avatar.jpg']).toContain('/signed/user-1/avatar.jpg');
  });

  it('returns no request for an empty list', async () => {
    const { client, batchRequests, signedRequests } = clientWithStubs({ userId: 'user-1' });

    await expect(
      resolveProfilePhotoUrls(client, [{ path: null }, { path: undefined }, { path: '' }])
    ).resolves.toEqual({});
    expect(batchRequests).toEqual([]);
    expect(signedRequests).toEqual([]);
  });
});
