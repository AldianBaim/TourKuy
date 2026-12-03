import { supabase } from "@/lib/supabase";

const RECEIPTS_BUCKET = "receipts";
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION_PX = 1400;

/**
 * Compress receipt image on the client using HTML5 canvas for fast mobile uploads.
 * Falls back to the original file if decoding fails (e.g., HEIC on unsupported browsers).
 */
async function compressReceiptImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size <= 350 * 1024) {
    return file;
  }

  return new Promise<Blob>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
        const scale = Math.min(
          MAX_DIMENSION_PX / width,
          MAX_DIMENSION_PX / height,
        );
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            resolve(blob);
          } else {
            resolve(file);
          }
        },
        "image/jpeg",
        0.82,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Validate, compress, and upload a receipt or transfer proof image to Supabase Storage.
 */
export async function uploadReceiptImage(
  tripId: string,
  file: File,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WebP).");
  }

  if (file.size > MAX_FILE_SIZE_BYTES * 2) {
    throw new Error("Ukuran gambar terlalu besar. Maksimal 10 MB sebelum kompresi.");
  }

  const compressed = await compressReceiptImage(file);

  if (compressed.size > MAX_FILE_SIZE_BYTES) {
    throw new Error("Ukuran gambar setelah kompresi masih di atas 5 MB.");
  }

  const contentType =
    compressed instanceof File ? compressed.type || "image/jpeg" : "image/jpeg";
  const ext =
    contentType === "image/png"
      ? "png"
      : contentType === "image/webp"
        ? "webp"
        : "jpg";

  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const filePath = `${tripId}/${Date.now()}-${randomSuffix}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .upload(filePath, compressed, {
      contentType,
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadError) {
    if (
      uploadError.message.toLowerCase().includes("bucket") ||
      uploadError.message.toLowerCase().includes("not found")
    ) {
      throw new Error(
        "Bucket Storage 'receipts' belum dibuat di Supabase. Jalankan SQL Storage dari supabase/schema.sql di SQL Editor.",
      );
    }
    throw new Error(`Gagal mengunggah bukti: ${uploadError.message}`);
  }

  const { data } = supabase.storage
    .from(RECEIPTS_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

/**
 * Best-effort cleanup of a previously uploaded receipt from Supabase Storage.
 */
export async function deleteReceiptImage(publicUrl: string | null | undefined) {
  if (!publicUrl) return;
  const marker = `/storage/v1/object/public/${RECEIPTS_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;

  const filePath = decodeURIComponent(publicUrl.slice(idx + marker.length));
  if (!filePath) return;

  await supabase.storage.from(RECEIPTS_BUCKET).remove([filePath]);
}
