import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface Storage {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
}

function local(): Storage {
  const root = path.resolve(process.env.STORAGE_LOCAL_DIR || "./.storage");
  const resolve = (key: string) => {
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new Error("Invalid storage key");
    return p;
  };
  return {
    async put(key, data) {
      const p = resolve(key);
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(/* turbopackIgnore: true */ p, data);
    },
    get: async (key) => new Uint8Array(await readFile(/* turbopackIgnore: true */ resolve(key))),
    delete: (key) => rm(resolve(key), { force: true }),
  };
}

function s3(): Storage {
  const Bucket = process.env.S3_BUCKET;
  const client = new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(process.env.S3_ENDPOINT),
    credentials: process.env.S3_ACCESS_KEY_ID
      ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" }
      : undefined,
  });
  return {
    async put(Key, Body, ContentType) { await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType })); },
    async get(Key) { return (await client.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToByteArray(); },
    async delete(Key) { await client.send(new DeleteObjectCommand({ Bucket, Key })); },
  };
}

let instance: Storage | undefined;
export const storage = () => (instance ??= process.env.STORAGE_DRIVER === "s3" ? s3() : local());
