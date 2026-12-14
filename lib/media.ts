import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { v2 as cloudinary } from 'cloudinary'
import { query } from '@/lib/db'

// Image storage: Cloudinary when configured, otherwise local disk +
// media_files table fallback (Render ephemeral disk survives via DB).
// Configure via CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET.

const PHOTOS_DIR = path.join(process.cwd(), 'data', 'photos')

const CLOUDINARY_URL = process.env.CLOUDINARY_URL
const cloudinaryEnabled = process.env.CLOUDINARY_ENABLED !== 'false'
const hasCloudinary = cloudinaryEnabled && !!(CLOUDINARY_URL || (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET))

if (hasCloudinary) {
  cloudinary.config(CLOUDINARY_URL
    ? { cloudinary_url: CLOUDINARY_URL }
    : {
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
      })
}

function parseDataUrl(du: string): { b64: string; mime: string; ext: string } | null {
  const m = String(du).match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/)
  if (!m || m[2].length > 8_000_000) return null
  const raw = m[1]
  const ext = raw === 'jpeg' ? 'jpg' : raw
  return { b64: m[2], mime: `image/${raw === 'jpg' ? 'jpeg' : raw}`, ext }
}

async function saveLocal(b64: string, mime: string, ext: string, tag: string): Promise<string> {
  fs.mkdirSync(PHOTOS_DIR, { recursive: true })
  const fname = `${tag}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`
  fs.writeFileSync(path.join(PHOTOS_DIR, fname), Buffer.from(b64, 'base64'))
  // persist to DB so photos survive Render redeploys (ephemeral disk)
  query(`INSERT INTO media_files (name, data, mime) VALUES ($1,$2,$3) ON CONFLICT (name) DO NOTHING`, [fname, b64, mime]).catch(() => {})
  return `/api/photo?file=${fname}`
}

// Uploads a data-URL image. Returns a URL/path string usable in <img src>.
// Never throws — returns null on failure so callers can degrade gracefully.
export async function uploadImage(dataUrl: string, folder: string, tag: string): Promise<string | null> {
  const parsed = parseDataUrl(dataUrl)
  if (!parsed) return null
  if (hasCloudinary) {
    try {
      const res = await cloudinary.uploader.upload(dataUrl, {
        folder,
        public_id: `${tag}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        resource_type: 'image',
        overwrite: false,
      })
      return res.secure_url || null
    } catch (e: any) {
      console.error('Cloudinary upload failed, falling back to local:', e?.message)
    }
  }
  try {
    return await saveLocal(parsed.b64, parsed.mime, parsed.ext, tag)
  } catch (e: any) {
    console.error('Local image save failed:', e?.message)
    return null
  }
}

// Batch helper — keeps the same slice/limit semantics the routes used.
export async function uploadImages(dataUrls: string[], folder: string, tag: string, max = 6): Promise<string[]> {
  const list = (dataUrls || []).slice(0, max)
  const out = await Promise.all(list.map((du, i) => uploadImage(du, folder, `${tag}_${i}`)))
  return out.filter(Boolean) as string[]
}
