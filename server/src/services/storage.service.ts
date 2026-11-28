import path from "node:path";
import { randomBytes } from "node:crypto";
import { GridFSBucket } from "mongodb";
import { getDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { badRequest } from "../utils/http-error.js";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

const ALLOWED = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["image/svg+xml", "svg"],
  ["application/pdf", "pdf"],
]);
const MAX_BYTES = 8 * 1024 * 1024;

export function parseDataUrl(dataUrl: string): { mime: string; buffer: Buffer } {
  const m = /^data:([\w/+.-]+)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) throw badRequest("File must be a data URL.");
  const mime = m[1]!.toLowerCase();
  const buffer = m[2] ? Buffer.from(m[3]!, "base64") : Buffer.from(decodeURIComponent(m[3]!), "utf8");
  return { mime, buffer };
}

/** Store raw bytes in MongoDB so uploads survive API restarts and deployments. */
export async function saveFile(buffer: Buffer, mime: string, folder: string): Promise<string> {
  const ext = ALLOWED.get(mime);
  if (!ext) throw badRequest("Unsupported file type. Use JPG, PNG, WEBP, GIF, SVG or PDF.");
  if (buffer.length > MAX_BYTES) throw badRequest("File is too large (max 8 MB).");
  const filename = `${folder}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  const bucket = new GridFSBucket(getDatabase(), { bucketName: "uploads" });
  await new Promise<void>((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, { metadata: { contentType: mime } });
    stream.once("error", reject);
    stream.once("finish", resolve);
    stream.end(buffer);
  });
  return `${env.API_URL ?? ""}/uploads/${filename}`;
}

export async function openStoredFile(folder: string, filename: string) {
  const bucket = new GridFSBucket(getDatabase(), { bucketName: "uploads" });
  const file = await bucket
    .find({ filename: `${folder}/${filename}` })
    .sort({ uploadDate: -1 })
    .limit(1)
    .next();
  if (!file) return null;
  const contentType =
    typeof file.metadata?.["contentType"] === "string" ? file.metadata["contentType"] : "application/octet-stream";
  return { stream: bucket.openDownloadStream(file._id), contentType };
}

export async function saveDataUrl(dataUrl: string, folder: string): Promise<string> {
  const { mime, buffer } = parseDataUrl(dataUrl);
  return saveFile(buffer, mime, folder);
}

/** Uploads `value` if it is a data URL; returns other values (existing URLs) unchanged. */
export async function persistImage(value: string, folder: string): Promise<string>;
export async function persistImage(value: string | undefined | null, folder: string): Promise<string | undefined>;
export async function persistImage(value: string | undefined | null, folder: string) {
  if (!value) return undefined;
  return value.startsWith("data:") ? saveDataUrl(value, folder) : value;
}
