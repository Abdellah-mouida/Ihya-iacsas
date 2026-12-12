import sharp from "sharp";
import { ApiError } from "@/lib/api/v1/errors";
import { detectAllowedChatImageMime } from "@/lib/chat/attachments";
import { uploadImageToCloudinary } from "@/lib/cloudinary";

export const MAX_ADMIN_IMAGE_BYTES = 8 * 1024 * 1024;
const ADMIN_IMAGE_LONG_SIDE = 1920;

export class MediaUploadError extends ApiError {
  constructor(status: number, code: string, message: string) {
    super(status, code, message);
    this.name = "MediaUploadError";
  }
}

export async function processAndUploadAdminImage(
  file: File,
  folder: "ihyaa-gallery" | "ihyaa-carousel",
): Promise<{ imageUrl: string; imageWidth: number; imageHeight: number }> {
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

  const imageUrl = await uploadImageToCloudinary(processed.data, folder);
  return {
    imageUrl,
    imageWidth: processed.width,
    imageHeight: processed.height,
  };
}
