import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";
import type { UploadApiErrorResponse, UploadApiResponse } from "cloudinary";
import type { Config } from "../config/env.js";
import type { Category } from "../models/index.js";
import { ApiError } from "../utils/http.js";

export type CloudinaryResourceType = "image" | "video" | "raw";

export interface AssetReference {
  publicId: string;
  resourceType: CloudinaryResourceType;
  format?: string;
}

export interface StoredAsset extends AssetReference {
  secureUrl: string;
  format: string;
  version: number;
  bytes: number;
}

export interface AssetStore {
  put(path: string, publicId: string, resourceType: CloudinaryResourceType): Promise<StoredAsset>;
  remove(asset: AssetReference): Promise<void>;
  read(asset: AssetReference, range?: string): Promise<Response>;
}

export function resourceTypeForCategory(category: Category): CloudinaryResourceType {
  if (category === "images") return "image";
  if (category === "videos" || category === "audio") return "video";
  return "raw";
}

export function cloudAssets(config: Config): AssetStore {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME, api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET, secure: true,
  });
  return {
    async put(path, publicId, resourceType) {
      try {
        const useChunkedUpload = (await stat(path)).size > 100_000_000;
        return await new Promise<StoredAsset>((resolve, reject) => {
          let settled = false;
          let source: ReturnType<typeof createReadStream> | undefined;
          let target: ReturnType<typeof cloudinary.uploader.upload_stream> | undefined;
          const fail = (error: Error) => {
            if (settled) return;
            settled = true;
            source?.destroy();
            target?.destroy();
            reject(error);
          };
          const options = {
            public_id: publicId, resource_type: resourceType, type: "authenticated" as const,
            overwrite: false, timeout: 180_000, ...(useChunkedUpload && { chunk_size: 20 * 1024 * 1024 }),
          };
          const onUpload = (error?: UploadApiErrorResponse, asset?: UploadApiResponse) => {
            if (error) return fail(Object.assign(new Error(error.message), { http_code: error.http_code }));
            if (!asset?.public_id || !asset.secure_url || asset.resource_type !== resourceType ||
                !asset.format || !Number.isInteger(asset.version) || !Number.isFinite(asset.bytes)) {
              return fail(new Error("Cloudinary returned incomplete upload metadata."));
            }
            settled = true;
            resolve({
              publicId: asset.public_id,
              secureUrl: asset.secure_url,
              resourceType,
              format: asset.format,
              version: asset.version,
              bytes: asset.bytes,
            });
          };
          target = useChunkedUpload
            ? cloudinary.uploader.upload_large_stream(options, onUpload)
            : cloudinary.uploader.upload_stream(options, onUpload);
          target.on("error", fail);
          source = createReadStream(path);
          source.on("error", fail);
          source.pipe(target);
        });
      } catch (error) {
        if (typeof error === "object" && error && "http_code" in error && error.http_code === 413) {
          throw new ApiError(413, "The file exceeds the storage provider’s upload limit.");
        }
        throw new ApiError(502, "Storage could not save the file. Please retry.");
      }
    },
    async remove(asset) {
      try {
        const response = await cloudinary.uploader.destroy(asset.publicId, {
          resource_type: asset.resourceType, type: "authenticated", invalidate: true,
        });
        if (!["ok", "not found"].includes(response.result)) throw new Error("Unexpected storage response");
      } catch {
        throw new ApiError(502, "Storage could not delete the file. Please retry.");
      }
    },
    async read(asset, range) {
      const format = asset.resourceType === "raw" ? "" : asset.format ?? "";
      const url = cloudinary.utils.private_download_url(asset.publicId, format, {
        resource_type: asset.resourceType, type: "authenticated", expires_at: Math.floor(Date.now() / 1000) + 90,
      });
      try {
        return await fetch(url, { headers: range ? { Range: range, "Accept-Encoding": "identity" } : { "Accept-Encoding": "identity" }, signal: AbortSignal.timeout(120_000) });
      } catch {
        throw new ApiError(502, "Storage could not open the file. Please retry.");
      }
    },
  };
}
