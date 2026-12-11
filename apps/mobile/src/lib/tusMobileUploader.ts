import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getApiBaseUrl } from '../config/env';
import { mobileTokenStorage } from './secureStorage';
import { mobileApiFetch } from './apiClient';

const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB resumable chunks matching Web
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB server limit (PE-02)

export type StudioUploadType =
  | 'order_original'
  | 'editor_edit'
  | 'booking_delivery'
  | 'watermark_asset';

export interface PickedStudioAsset {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  webFile?: File;
}

export interface TusTransferCallbacks {
  onProgress: (bytesUploaded: number, totalBytes: number, pct: number) => void;
  shouldPause: () => boolean;
}

export interface TusTransferResult {
  status: 'completed' | 'paused';
  uploadUrl: string | null;
  bytesUploaded: number;
  photoId?: string;
}

function toBase64Utf8(str: string): string {
  const utf8Bytes = encodeURIComponent(str).replace(
    /%([0-9A-F]{2})/g,
    (_match, hex: string) => String.fromCharCode(parseInt(hex, 16))
  );
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  let i = 0;
  while (i < utf8Bytes.length) {
    const c1 = utf8Bytes.charCodeAt(i++);
    const hasC2 = i < utf8Bytes.length;
    const c2 = hasC2 ? utf8Bytes.charCodeAt(i++) : 0;
    const hasC3 = i < utf8Bytes.length;
    const c3 = hasC3 ? utf8Bytes.charCodeAt(i++) : 0;

    const enc1 = c1 >> 2;
    const enc2 = ((c1 & 3) << 4) | (c2 >> 4);
    const enc3 = ((c2 & 15) << 2) | (c3 >> 6);
    const enc4 = c3 & 63;

    output +=
      chars.charAt(enc1) +
      chars.charAt(enc2) +
      (hasC2 ? chars.charAt(enc3) : '=') +
      (hasC3 ? chars.charAt(enc4) : '=');
  }
  return output;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/[\r\n\s]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  let bufferLength = clean.length * 0.75;
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = lookup[clean.charCodeAt(i)]!;
    const encoded2 = lookup[clean.charCodeAt(i + 1)]!;
    const encoded3 = lookup[clean.charCodeAt(i + 2)]!;
    const encoded4 = lookup[clean.charCodeAt(i + 3)]!;

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (p < bufferLength) bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    if (p < bufferLength) bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
  }

  return bytes;
}

function encodeTusMetadata(meta: Record<string, string>): string {
  return Object.entries(meta)
    .filter(([, val]) => Boolean(val))
    .map(([key, val]) => `${key} ${toBase64Utf8(val)}`)
    .join(',');
}

/**
 * Uploads a selected studio asset via TUS v1.0.0 resumable 2 MB binary chunks,
 * matching apps/web/src/components/upload/TusFileUploader.tsx and apps/server/src/engines/tus.engine.ts.
 */
export async function executeResumableStudioUpload(params: {
  asset: PickedStudioAsset;
  uploadType: StudioUploadType;
  targetId: string;
  photoId?: string;
  existingUploadUrl?: string | null;
  callbacks: TusTransferCallbacks;
}): Promise<TusTransferResult> {
  const { asset, uploadType, targetId, photoId, existingUploadUrl, callbacks } = params;

  if (asset.fileSize > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 50 MB studio per-file limit (Requirement PE-02).');
  }

  const token = await mobileTokenStorage.getAccessToken();
  if (!token) {
    throw new Error('Authentication required before uploading studio files.');
  }

  // Resolve exact byte length on native filesystem if picker omitted fileSize
  let totalBytes = asset.fileSize;
  if ((!totalBytes || totalBytes <= 0) && Platform.OS !== 'web') {
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (info.exists && 'size' in info && typeof info.size === 'number') {
      totalBytes = info.size;
    }
  }

  if (!totalBytes || totalBytes <= 0) {
    throw new Error('Unable to determine file size for studio upload.');
  }

  let uploadUrl = existingUploadUrl ?? null;
  let offset = 0;

  // 1. Resume check via TUS HEAD
  if (uploadUrl) {
    try {
      const headRes = await fetch(uploadUrl, {
        method: 'HEAD',
        headers: {
          Authorization: `Bearer ${token}`,
          'Tus-Resumable': '1.0.0',
        },
      });
      if (headRes.ok) {
        offset = Number(headRes.headers.get('Upload-Offset') || '0');
      } else {
        uploadUrl = null;
      }
    } catch {
      uploadUrl = null;
    }
  }

  // 2. Initialize TUS resource via POST /uploads/tus
  if (!uploadUrl) {
    const metadataHeader = encodeTusMetadata({
      uploadType,
      targetId,
      photoId: photoId || '',
      filename: asset.fileName || `studio_${Date.now()}.jpg`,
      filetype: asset.mimeType || 'image/jpeg',
    });

    const createRes = await fetch(`${getApiBaseUrl()}/uploads/tus`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Tus-Resumable': '1.0.0',
        'Upload-Length': String(totalBytes),
        'Upload-Metadata': metadataHeader,
      },
    });

    if (!createRes.ok) {
      const errBody = (await createRes.json().catch(() => ({}))) as { message?: string };
      throw new Error(errBody.message || 'Failed to initialize resumable transfer.');
    }

    const location = createRes.headers.get('Location');
    if (!location) {
      throw new Error('Server did not return a TUS Location header.');
    }

    // Normalize TUS Location onto active API base URL so reverse-proxy internal hosts
    // (e.g. http://127.0.0.1:4000) never downgrade HTTPS or break iOS ATS.
    const tusIdx = location.indexOf('/uploads/tus/');
    uploadUrl =
      tusIdx !== -1
        ? `${getApiBaseUrl()}${location.slice(tusIdx)}`
        : location;
  }

  let createdPhotoId: string | undefined;

  // 3. Stream binary chunks via TUS PATCH
  try {
    while (offset < totalBytes) {
      if (callbacks.shouldPause()) {
        return {
          status: 'paused',
          uploadUrl,
          bytesUploaded: offset,
        };
      }

      const chunkLength = Math.min(CHUNK_SIZE_BYTES, totalBytes - offset);
      let chunkBody: Blob | Uint8Array;

      if (Platform.OS === 'web' && asset.webFile) {
        chunkBody = asset.webFile.slice(offset, offset + chunkLength);
      } else {
        const chunkBase64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
          position: offset,
          length: chunkLength,
        });
        chunkBody = base64ToUint8Array(chunkBase64);
      }

      const patchRes = await fetch(uploadUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Tus-Resumable': '1.0.0',
          'Content-Type': 'application/offset+octet-stream',
          'Upload-Offset': String(offset),
        },
        body: chunkBody as unknown as BodyInit,
      });

      if (!patchRes.ok) {
        const errBody = (await patchRes.json().catch(() => ({}))) as { message?: string };
        throw new Error(
          errBody.message || 'Transfer interrupted. Tap Resume to continue from last byte.'
        );
      }

      const newOffsetHeader = patchRes.headers.get('Upload-Offset');
      offset = newOffsetHeader ? Number(newOffsetHeader) : offset + chunkLength;

      const returnedPhotoId = patchRes.headers.get('X-ICX-Photo-Id');
      if (returnedPhotoId) {
        createdPhotoId = returnedPhotoId;
      }

      const pct = Math.min(100, Math.round((offset / totalBytes) * 100));
      callbacks.onProgress(offset, totalBytes, pct);
    }

    return {
      status: 'completed',
      uploadUrl: null,
      bytesUploaded: totalBytes,
      photoId: createdPhotoId,
    };
  } catch (tusError) {
    // Fallback to /uploads/direct if native binary body streaming is blocked by a platform proxy
    if (offset === 0 && Platform.OS !== 'web' && totalBytes <= 15 * 1024 * 1024) {
      const fullBase64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const directRes = await mobileApiFetch<{
        status: string;
        result: { id?: string };
      }>('/uploads/direct', {
        method: 'POST',
        body: JSON.stringify({
          uploadType,
          targetId,
          photoId,
          filename: asset.fileName || `studio_${Date.now()}.jpg`,
          filetype: asset.mimeType || 'image/jpeg',
          base64Data: fullBase64,
        }),
      });
      callbacks.onProgress(totalBytes, totalBytes, 100);
      return {
        status: 'completed',
        uploadUrl: null,
        bytesUploaded: totalBytes,
        photoId: directRes.result?.id,
      };
    }
    throw tusError;
  }
}
