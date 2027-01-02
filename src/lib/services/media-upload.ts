import sharp from "sharp";
import { ApiError } from "@/lib/api/v1/errors";
import { detectAllowedChatImageMime } from "@/lib/chat/attachments";
import {
  findCloudinaryResource,
  uploadImageToCloudinaryDetailed,
} from "@/lib/cloudinary";

export const MAX_ADMIN_IMAGE_BYTES = 8 * 1024 * 1024;
const ADMIN_IMAGE_LONG_SIDE = 1920;

export type AdminMediaFolder =
  | "ihyaa-gallery"
  | "ihyaa-carousel"
  | `ihyaa/branches/${string}`;

export class MediaUploadError extends ApiError {
  constructor(status: number, code: string, message: string) {
    super(status, code, message);
    this.name = "MediaUploadError";
  }
}

export async function processAndUploadAdminImage(
  file: File,
  folder: AdminMediaFolder,
  options?: { publicId?: string; overwrite?: boolean },
): Promise<{
  imageUrl: string;
  publicId: string;
  imageWidth: number;
  imageHeight: number;
}> {
  if (file.size === 0) {
    throw new MediaUploadError(400, "INVALID_IMAGE", "Image file is empty.");
  }
  if (file.size > MAX_ADMIN_IMAGE_BYTES) {
    throw new MediaUploadError(
      413,
      "PAYLOAD_TOO_LARGE",
      "Image file size exceeds the 8MB limit.",
    );
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  const detected = detectAllowedChatImageMime(rawBuffer);
  if (!detected) {
    throw new MediaUploadError(
      400,
      "UNSUPPORTED_MEDIA_TYPE",
      "Only JPG, PNG, and WebP images are supported.",
    );
  }

  let processed: { data: Buffer; width: number; height: number };
  try {
    const out = await sharp(rawBuffer, {
      failOn: "error",
      limitInputPixels: 25_000_000,
    })
      .rotate()
      .resize({
        width: ADMIN_IMAGE_LONG_SIDE,
        height: ADMIN_IMAGE_LONG_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });
    processed = {
      data: out.data,
      width: out.info.width,
      height: out.info.height,
    };
  } catch {
    throw new MediaUploadError(
      400,
      "INVALID_IMAGE",
      "Invalid or corrupted image file.",
    );
  }

  const deterministicPublicId = options?.publicId?.trim() || undefined;
  const overwrite = options?.overwrite ?? false;

  if (deterministicPublicId && !overwrite) {
    const cleanFolder = folder.replace(/\/+$/, "");
    const fullId = deterministicPublicId.startsWith(`${cleanFolder}/`)
      ? deterministicPublicId
      : `${cleanFolder}/${deterministicPublicId}`;
    const existing = await findCloudinaryResource(fullId).catch(() => null);
    if (existing) {
      return {
        imageUrl: existing.secure_url,
        publicId: existing.public_id,
        imageWidth: existing.width ?? processed.width,
        imageHeight: existing.height ?? processed.height,
      };
    }
  }

  const uploaded = await uploadImageToCloudinaryDetailed(processed.data, folder, {
    publicId: deterministicPublicId,
    overwrite,
    mimeType: "image/webp",
  });
  return {
    imageUrl: uploaded.secure_url,
    publicId: uploaded.public_id,
    imageWidth: processed.width,
    imageHeight: processed.height,
  };
}
