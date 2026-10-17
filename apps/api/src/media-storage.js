import { createReadStream } from 'node:fs';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
if (!['local', 's3'].includes(provider)) throw new Error('STORAGE_PROVIDER must be local or s3.');
const s3Config = {
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || 'auto',
  bucket: process.env.S3_BUCKET,
  accessKeyId: process.env.S3_ACCESS_KEY_ID,
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
};
if (provider === 's3' && Object.values(s3Config).some(value => !value)) {
  throw new Error('S3 storage requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.');
}

const client = provider === 's3' ? new S3Client({
  endpoint: s3Config.endpoint,
  region: s3Config.region,
  forcePathStyle: true,
  credentials: { accessKeyId: s3Config.accessKeyId, secretAccessKey: s3Config.secretAccessKey }
}) : null;

export const mediaStorageProvider = provider;
export const remoteMediaStorage = provider === 's3';

export async function putMediaFile(key, filePath, contentType) {
  if (!client) throw new Error('Remote media storage is not enabled.');
  await client.send(new PutObjectCommand({ Bucket: s3Config.bucket, Key: safeKey(key), Body: createReadStream(filePath), ContentType: contentType }));
}

export async function getMediaObject(key, range) {
  if (!client) throw new Error('Remote media storage is not enabled.');
  const result = await client.send(new GetObjectCommand({ Bucket: s3Config.bucket, Key: safeKey(key), ...(range ? { Range: range } : {}) }));
  return {
    body: result.Body,
    contentLength: result.ContentLength,
    contentRange: result.ContentRange,
    contentType: result.ContentType,
    acceptRanges: result.AcceptRanges
  };
}

export async function deleteMediaObject(key) {
  if (!client) return;
  await client.send(new DeleteObjectCommand({ Bucket: s3Config.bucket, Key: safeKey(key) }));
}

function safeKey(value) {
  const key = String(value || '');
  if (!key || key.startsWith('/') || key.split('/').some(part => !part || part === '.' || part === '..') || key.includes('\\')) {
    throw new Error('Invalid media object key.');
  }
  return key;
}
