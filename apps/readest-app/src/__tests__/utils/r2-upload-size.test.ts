/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AwsV4Signer } from 'aws4fetch';

// Audit of 2 Dec 2026, hole 1: the presigned PUT did not sign Content-Length
// (aws4fetch drops it unless `allHeaders` is set), so a reader could declare
// 1 byte and send 5 GB. The URL must now be good for the declared size only.

import { r2Storage } from '@/utils/r2';
import { objectSize } from '@/utils/object';

const ENV = {
  R2_ACCOUNT_ID: 'acct',
  R2_ACCESS_KEY_ID: 'AKIDEXAMPLE',
  R2_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
  R2_REGION: 'auto',
  R2_BUCKET_NAME: 'bucket',
  OBJECT_STORAGE_TYPE: 'r2',
};
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const [k, v] of Object.entries(ENV)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
});
afterEach(() => {
  for (const k of Object.keys(ENV)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

// What R2 does on the PUT: rebuild the signature from the request it receives
// (with the Content-Length the client really sent) and compare.
const signatureFor = async (signedUrl: string, sentLength: number) => {
  const url = new URL(signedUrl);
  const expected = url.searchParams.get('X-Amz-Signature');
  const datetime = url.searchParams.get('X-Amz-Date')!;
  url.searchParams.delete('X-Amz-Signature');
  const signer = new AwsV4Signer({
    url: url.toString(),
    method: 'PUT',
    headers: { 'Content-Length': String(sentLength) },
    accessKeyId: ENV.R2_ACCESS_KEY_ID,
    secretAccessKey: ENV.R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
    datetime,
    signQuery: true,
    allHeaders: true,
  });
  const signed = await signer.sign();
  return { expected, got: signed.url.searchParams.get('X-Amz-Signature') };
};

describe('r2Storage.getUploadSignedUrl', () => {
  it('signs Content-Length into the URL', async () => {
    const url = new URL(await r2Storage.getUploadSignedUrl('bucket', 'u/Books/a.epub', 1234, 1800));
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;host');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('1800');
    expect(url.pathname).toBe('/bucket/u/Books/a.epub');
  });

  it('is valid for the declared size and for no other size', async () => {
    const url = await r2Storage.getUploadSignedUrl('bucket', 'u/Books/a.epub', 1234, 1800);
    const same = await signatureFor(url, 1234);
    expect(same.got).toBe(same.expected);
    const bigger = await signatureFor(url, 5 * 1024 * 1024 * 1024);
    expect(bigger.got).not.toBe(bigger.expected);
  });

  it.each([[-1], [1.5], [Number.NaN]])('refuses a content length of %s', async (length) => {
    await expect(
      r2Storage.getUploadSignedUrl('bucket', 'u/Books/a.epub', length, 1800),
    ).rejects.toThrow();
  });
});

describe('objectSize', () => {
  it('reads the stored size from the HEAD response', async () => {
    vi.spyOn(r2Storage, 'headObject').mockResolvedValue(
      new Response(null, { status: 200, headers: { 'Content-Length': '987654' } }),
    );
    expect(await objectSize('u/Books/a.epub')).toBe(987654);
  });

  it('is null when the object is missing or the size unreadable', async () => {
    const head = vi.spyOn(r2Storage, 'headObject');
    head.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await objectSize('u/missing.epub')).toBeNull();
    head.mockRejectedValueOnce(new Error('network'));
    expect(await objectSize('u/a.epub')).toBeNull();
  });
});
