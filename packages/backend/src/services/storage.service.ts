// ========================================================================
// Storage Service
// Tenant-Scoped Object Storage Integration with Supabase Storage
// Private bucket: 'school-documents', signed URLs, strict MIME & size validation
// Dual engine: Supabase Storage in cloud, in-memory buffer fallback in test mode
// ========================================================================

import crypto from 'crypto';
import { getDatabaseClient, getSupabaseClient, isPostgresDatabaseActive, isSupabaseDatabaseActive, PostgresDatabaseClient } from '../db/client.js';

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
  uploadedBy: string;
  locationId?: string | null;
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
  private inMemoryFiles: Map<string, { buffer: Buffer; mimeType: string; schoolId: string; uploadedBy: string }> = new Map();
  private bucketChecked = false;

  constructor(private readonly cloudClientOverride?: ReturnType<typeof getSupabaseClient>) {}

  private getCloudClient() {
    return this.cloudClientOverride || (isSupabaseDatabaseActive() ? getSupabaseClient() : null);
  }

  private getDirectPostgresClient(): PostgresDatabaseClient | null {
    if (this.cloudClientOverride || !isPostgresDatabaseActive()) return null;
    const db = getDatabaseClient();
    return db instanceof PostgresDatabaseClient ? db : null;
  }

  private async recordOwnership(
    client: any,
    row: { storage_path: string; school_id: string; uploaded_by: string; location_id: string | null; category: string }
  ): Promise<void> {
    const pgDb = this.getDirectPostgresClient();
    if (pgDb) {
      await pgDb.execute(
        'INSERT INTO school_storage_objects (storage_path, school_id, uploaded_by, location_id, category) VALUES ($1, $2, $3, $4, $5)',
        [row.storage_path, row.school_id, row.uploaded_by, row.location_id, row.category]
      );
      return;
    }
    const { error } = await client.from('school_storage_objects').insert(row);
    if (error) throw new Error(error.message);
  }

  private async verifyOwnership(client: any, storagePath: string, schoolId: string, uploadedBy: string): Promise<boolean> {
    const pgDb = this.getDirectPostgresClient();
    if (pgDb) {
      const row = await pgDb.queryOne<{ storage_path: string }>(
        'SELECT storage_path FROM school_storage_objects WHERE storage_path = $1 AND school_id = $2 AND uploaded_by = $3 LIMIT 1',
        [storagePath, schoolId, uploadedBy]
      );
      return Boolean(row);
    }
    const { data, error } = await client.from('school_storage_objects')
      .select('storage_path').eq('storage_path', storagePath).eq('school_id', schoolId).eq('uploaded_by', uploadedBy).maybeSingle();
    return !error && Boolean(data);
  }

  private async removeOwnership(client: any, storagePath: string, schoolId: string): Promise<void> {
    const pgDb = this.getDirectPostgresClient();
    if (pgDb) {
      await pgDb.execute(
        'DELETE FROM school_storage_objects WHERE storage_path = $1 AND school_id = $2',
        [storagePath, schoolId]
      );
      return;
    }
    const { error } = await client.from('school_storage_objects').delete().eq('storage_path', storagePath);
    if (error) throw new Error(error.message);
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketChecked) return;
    const client = this.getCloudClient();
    if (!client) return;

    try {
      const { data: buckets, error: listError } = await client.storage.listBuckets();
      if (listError) throw listError;
      const exists = buckets?.some(b => b.name === BUCKET_NAME);
      if (!exists) {
        const { error: createError } = await client.storage.createBucket(BUCKET_NAME, {
          public: false,
          fileSizeLimit: MAX_FILE_SIZE_BYTES,
        });
        if (createError) throw createError;
      }
      this.bucketChecked = true;
    } catch (err: any) {
      throw new Error(`Penyimpanan berkas belum siap: ${err.message}`);
    }
  }

  async uploadFile(options: UploadOptions): Promise<UploadResult> {
    const { schoolId, category = 'documents', fileName, uploadedBy } = options;

    if (!schoolId) {
      throw new Error('School ID is required for tenant storage isolation.');
    }
    if (!uploadedBy) throw new Error('Pemilik berkas wajib diketahui');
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

    const client = this.getCloudClient();
    if (client) {
      try {
        await this.ensureBucket();
        const { error } = await client.storage
          .from(BUCKET_NAME)
          .upload(storagePath, buffer, {
            contentType: mimeType,
            upsert: false,
          });

        if (error) {
          throw new Error(`Penyimpanan berkas gagal: ${error.message}`);
        } else {
          try {
            await this.recordOwnership(client, {
              storage_path: storagePath,
              school_id: schoolId,
              uploaded_by: uploadedBy,
              location_id: options.locationId || null,
              category,
            });
          } catch (metadataErr: any) {
            await client.storage.from(BUCKET_NAME).remove([storagePath]);
            throw new Error(`Kepemilikan berkas gagal dicatat: ${metadataErr.message}`);
          }
          // Generate initial signed URL (expires in 24 hours)
          const { data: signedData, error: signError } = await client.storage
            .from(BUCKET_NAME)
            .createSignedUrl(storagePath, 86400);
          if (signError || !signedData?.signedUrl) {
            await client.storage.from(BUCKET_NAME).remove([storagePath]);
            await this.removeOwnership(client, storagePath, schoolId).catch(() => {});
            throw new Error(signError?.message || 'Tautan berkas gagal dibuat');
          }

          return {
            storage_path: storagePath,
            file_url: signedData.signedUrl,
            file_name: cleanFileName,
            file_size: buffer.length,
            mime_type: mimeType,
          };
        }
      } catch (err: any) {
        throw err;
      }
    } else if (process.env.NODE_ENV === 'test') {
      this.inMemoryFiles.set(storagePath, { buffer, mimeType, schoolId, uploadedBy });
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

  async getSignedUrl(schoolId: string, uploadedBy: string, storagePath: string, expiresInSeconds: number = 3600): Promise<string> {
    if (!storagePath || typeof storagePath !== 'string') throw new Error('Path berkas wajib diisi');

    // Enforce strict tenant isolation on storage path
    if (!storagePath.startsWith(`schools/${schoolId}/`) || storagePath.includes('..') || storagePath.includes('\\')) {
      throw new Error('Access denied: cross-tenant document path.');
    }

    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) throw new Error('Masa berlaku tautan tidak valid');
    const client = this.getCloudClient();
    if (client) {
      try {
        const isOwner = await this.verifyOwnership(client, storagePath, schoolId, uploadedBy);
        if (!isOwner) throw new Error('Akses berkas ditolak');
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
    if (process.env.NODE_ENV === 'test' && this.inMemoryFiles.get(storagePath)?.uploadedBy === uploadedBy) return storagePath;
    throw new Error('Berkas tidak tersedia');
  }

  /**
   * Generate a signed URL for an authorized school staff member (e.g., PPDB reviewer)
   * without requiring them to be the original uploader, while enforcing strict tenant isolation.
   */
  async getAuthorizedSignedUrl(schoolId: string, storagePath: string, expiresInSeconds: number = 3600): Promise<string> {
    if (!storagePath || typeof storagePath !== 'string') throw new Error('Path berkas wajib diisi');
    if (!storagePath.startsWith(`schools/${schoolId}/`) || storagePath.includes('..') || storagePath.includes('\\')) {
      throw new Error('Access denied: cross-tenant document path.');
    }
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 3600) {
      throw new Error('Masa berlaku tautan tidak valid');
    }

    const client = this.getCloudClient();
    if (client) {
      let exists = false;
      const pgDb = this.getDirectPostgresClient();
      if (pgDb) {
        const row = await pgDb.queryOne<{ storage_path: string }>(
          'SELECT storage_path FROM school_storage_objects WHERE storage_path = $1 AND school_id = $2 LIMIT 1',
          [storagePath, schoolId]
        );
        exists = !!row;
      } else {
        const { data, error } = await client.from('school_storage_objects')
          .select('storage_path').eq('storage_path', storagePath).eq('school_id', schoolId).maybeSingle();
        exists = !error && !!data;
      }
      if (!exists) throw new Error('Akses berkas ditolak');

      const { data, error } = await client.storage
        .from(BUCKET_NAME)
        .createSignedUrl(storagePath, expiresInSeconds);
      if (!error && data?.signedUrl) return data.signedUrl;
      throw new Error(error?.message || 'Berkas tidak tersedia');
    }

    if (process.env.NODE_ENV === 'test' && this.inMemoryFiles.get(storagePath)?.schoolId === schoolId) {
      return storagePath;
    }
    throw new Error('Berkas tidak tersedia');
  }

  async deleteFile(schoolId: string, storagePath: string): Promise<boolean> {
    if (!storagePath.startsWith(`schools/${schoolId}/`) || storagePath.includes('..') || storagePath.includes('\\')) {
      throw new Error('Access denied: cross-tenant document deletion.');
    }
    const client = this.getCloudClient();
    if (client) {
      const { data, error } = await client.storage.from(BUCKET_NAME).remove([storagePath]);
      if (error) throw new Error(`Penghapusan berkas gagal: ${error.message}`);
      try {
        await this.removeOwnership(client, storagePath, schoolId);
      } catch (metadataErr: any) {
        throw new Error(`Kepemilikan berkas gagal dihapus: ${metadataErr.message}`);
      }
      return Boolean(data?.length);
    }
    if (process.env.NODE_ENV === 'test') return this.inMemoryFiles.delete(storagePath);
    throw new Error('Penyimpanan berkas belum tersedia');
  }
}

export const storageService = new StorageService();
