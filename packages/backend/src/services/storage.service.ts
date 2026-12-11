// ========================================================================
// Storage Service
// Tenant-Scoped Object Storage Integration with Supabase Storage
// Private bucket: 'school-documents', signed URLs, strict MIME & size validation
// Dual engine: Supabase Storage in cloud, in-memory buffer fallback in test mode
// ========================================================================

import crypto from 'crypto';
import { getSupabaseClient, isSupabaseDatabaseActive } from '../db/client.js';

export const BUCKET_NAME = 'school-documents';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'application/octet-stream',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface UploadOptions {
  schoolId: string;
  category?: 'documents' | 'photos' | 'receipts' | 'admissions' | 'assignments';
  fileName: string;
  mimeType?: string;
  fileBuffer?: Buffer;
  base64Data?: string;
  fileSize?: number;
}

export interface UploadResult {
  storage_path: string;
  file_url: string;
  file_name: string;
  file_size: number;
  mime_type: string;
}

export class StorageService {
  private inMemoryFiles: Map<string, { buffer: Buffer; mimeType: string }> = new Map();
  private bucketChecked = false;

  private async ensureBucket(): Promise<void> {
    if (this.bucketChecked) return;
    const client = getSupabaseClient();
    if (!client || !isSupabaseDatabaseActive()) return;

    try {
      const { data: buckets } = await client.storage.listBuckets();
      const exists = buckets?.some(b => b.name === BUCKET_NAME);
      if (!exists) {
        await client.storage.createBucket(BUCKET_NAME, {
          public: false,
          fileSizeLimit: MAX_FILE_SIZE_BYTES,
        });
      }
      this.bucketChecked = true;
    } catch (err: any) {
      console.warn('[StorageService] Bucket check/create note:', err.message);
    }
  }

  async uploadFile(options: UploadOptions): Promise<UploadResult> {
    const { schoolId, category = 'documents', fileName } = options;

    if (!schoolId) {
      throw new Error('School ID is required for tenant storage isolation.');
    }
    if (!['documents', 'photos', 'receipts', 'admissions', 'assignments'].includes(category)) {
      throw new Error('Kategori berkas tidak valid');
    }

    let buffer: Buffer;
    if (options.fileBuffer) {
      buffer = options.fileBuffer;
    } else if (options.base64Data) {
      const base64Clean = options.base64Data.replace(/^data:([A-Za-z-+/]+);base64,/, '');
      buffer = Buffer.from(base64Clean, 'base64');
    } else throw new Error('Berkas wajib diisi');
    if (buffer.length === 0) throw new Error('Berkas kosong');
    if (options.fileSize !== undefined && options.fileSize !== buffer.length) throw new Error('Ukuran berkas tidak cocok');

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new Error(`File size (${(buffer.length / 1024 / 1024).toFixed(2)} MB) exceeds maximum allowed size of 10 MB.`);
    }

    if (!options.mimeType || !ALLOWED_MIME_TYPES.has(options.mimeType)) throw new Error('Jenis berkas tidak didukung');
    const mimeType = options.mimeType;

    const cleanFileName = (fileName || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fileId = crypto.randomUUID();
    const year = new Date().getFullYear();
    const storagePath = `schools/${schoolId}/${category}/${year}/${fileId}-${cleanFileName}`;

    const client = getSupabaseClient();
    if (client && isSupabaseDatabaseActive()) {
      try {
        await this.ensureBucket();
        const { error } = await client.storage
          .from(BUCKET_NAME)
          .upload(storagePath, buffer, {
            contentType: mimeType,
            upsert: true,
          });

        if (error) {
          throw new Error(`Penyimpanan berkas gagal: ${error.message}`);
        } else {
          // Generate initial signed URL (expires in 24 hours)
          const { data: signedData } = await client.storage
            .from(BUCKET_NAME)
            .createSignedUrl(storagePath, 86400);

          return {
            storage_path: storagePath,
            file_url: signedData?.signedUrl || storagePath,
            file_name: cleanFileName,
            file_size: buffer.length,
            mime_type: mimeType,
          };
        }
      } catch (err: any) {
        throw err;
      }
    } else if (process.env.NODE_ENV === 'test') {
      this.inMemoryFiles.set(storagePath, { buffer, mimeType });
    } else {
      throw new Error('Penyimpanan berkas belum tersedia');
    }

    // In-memory or fallback return
    return {
      storage_path: storagePath,
      file_url: `https://storage.sms-saas.internal/${storagePath}`,
      file_name: cleanFileName,
      file_size: buffer.length,
      mime_type: mimeType,
    };
  }

  async getSignedUrl(schoolId: string, storagePath: string, expiresInSeconds: number = 3600): Promise<string> {
    if (!storagePath || typeof storagePath !== 'string') throw new Error('Path berkas wajib diisi');

    // Enforce strict tenant isolation on storage path
    if (!storagePath.startsWith(`schools/${schoolId}/`) || storagePath.includes('..') || storagePath.includes('\\')) {
      throw new Error('Access denied: cross-tenant document path.');
    }

    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) throw new Error('Masa berlaku tautan tidak valid');
    const client = getSupabaseClient();
    if (client && isSupabaseDatabaseActive()) {
      try {
        const { data, error } = await client.storage
          .from(BUCKET_NAME)
          .createSignedUrl(storagePath, expiresInSeconds);

        if (!error && data?.signedUrl) {
          return data.signedUrl;
        }
        throw new Error(error?.message || 'Berkas tidak tersedia');
      } catch (err: any) {
        throw err;
      }
    }
    if (process.env.NODE_ENV === 'test' && this.inMemoryFiles.has(storagePath)) return storagePath;
    throw new Error('Berkas tidak tersedia');
  }

  async deleteFile(schoolId: string, storagePath: string): Promise<boolean> {
    if (!storagePath.startsWith(`schools/${schoolId}/`)) {
      throw new Error('Access denied: cross-tenant document deletion.');
    }

    this.inMemoryFiles.delete(storagePath);

    const client = getSupabaseClient();
    if (client && isSupabaseDatabaseActive()) {
      try {
        const { error } = await client.storage.from(BUCKET_NAME).remove([storagePath]);
        return !error;
      } catch (err: any) {
        console.warn('[StorageService] Failed to delete file from Supabase:', err.message);
      }
    }

    return true;
  }
}

export const storageService = new StorageService();
