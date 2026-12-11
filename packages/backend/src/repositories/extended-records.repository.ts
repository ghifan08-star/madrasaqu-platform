// ========================================================================
// Extended Records Repository
// Specialized child entities for student history, staff qualifications,
// experience, certifications, and generic user documents.
// ========================================================================

import {
  getDatabaseClient,
  getMemoryDbClient,
  getSupabaseClient,
  isPostgresDatabaseActive,
  isSupabaseDatabaseActive,
  PostgresDatabaseClient,
} from '../db/client.js';
import {
  StudentPreviousAcademicRecord,
  StudentAchievement,
  StaffQualification,
  StaffProfessionalExperience,
  StaffCertification,
  UserDocument,
} from '../types/index.js';

const PREV_RECORD_COLS = ['school_id', 'student_user_id', 'academic_year', 'previous_school_name', 'class_name', 'board', 'result', 'marks_grade', 'remarks', 'attachment_url'];
const ACHIEVEMENT_COLS = ['school_id', 'student_user_id', 'achievement_date', 'title', 'category', 'level', 'award_position', 'description', 'attachment_url'];
const QUALIFICATION_COLS = ['school_id', 'staff_user_id', 'education_level', 'qualification_name', 'institution', 'board_university', 'passing_year', 'marks_grade', 'specialization', 'certificate_url', 'remarks'];
const EXPERIENCE_COLS = ['school_id', 'staff_user_id', 'organization', 'designation', 'from_date', 'to_date', 'duration', 'responsibilities', 'experience_letter_url', 'remarks'];
const CERTIFICATION_COLS = ['school_id', 'staff_user_id', 'certification_name', 'issuing_organization', 'issue_date', 'expiry_date', 'credential_number', 'attachment_url', 'remarks'];
const DOCUMENT_COLS = ['school_id', 'user_id', 'document_type', 'document_name', 'document_number', 'issue_date', 'expiry_date', 'file_url', 'file_name', 'file_size', 'mime_type', 'remarks'];

function pickCols(record: Record<string, any>, allowed: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const col of allowed) {
    if (record[col] !== undefined) out[col] = record[col];
  }
  return out;
}

export class ExtendedRecordsRepository {
  private mem = getMemoryDbClient();

  private async cloudRows<T>(table: string, column: string, id: string): Promise<T[]> {
    const client = getSupabaseClient();
    if (!client) throw new Error('Extended records storage unavailable');
    const { data, error } = await client.from(table).select('*').eq(column, id);
    if (error) throw new Error(`Extended records lookup failed: ${error.message}`);
    return (data || []) as T[];
  }

  private async cloudInsert<T>(table: string, record: Record<string, any>, columns: string[]): Promise<T> {
    const client = getSupabaseClient();
    if (!client) throw new Error('Extended records storage unavailable');
    const { data, error } = await client.from(table).insert(pickCols(record, columns)).select().single();
    if (error || !data) throw new Error(`Extended records save failed: ${error?.message || 'no row returned'}`);
    return data as T;
  }

  private async cloudInsertMany<T>(table: string, records: Record<string, any>[], columns: string[]): Promise<T[]> {
    if (records.length === 0) return [];
    const client = getSupabaseClient();
    if (!client) throw new Error('Extended records storage unavailable');
    const picked = records.map(record => pickCols(record, columns));
    const keys = [...new Set(picked.flatMap(record => Object.keys(record)))];
    const payload = picked.map(record => Object.fromEntries(keys.map(key => [key, record[key] ?? null])));
    const { data, error } = await client.from(table).insert(payload).select();
    if (error) throw new Error(`Extended records batch save failed: ${error.message}`);
    if (!data || data.length !== records.length) throw new Error('Extended records batch result is uncertain; verify readback before retrying');
    return data as T[];
  }

  private async insertManyPostgres<T extends Record<string, any>>(table: string, records: Record<string, any>[], columns: string[]): Promise<T[]> {
    if (!this.pg) throw new Error('PostgreSQL storage unavailable');
    if (records.length === 0) return [];
    const client = await this.pg.getPool().connect();
    try {
      await client.query('BEGIN');
      const inserted: T[] = [];
      for (const record of records) {
        const values = pickCols(record, columns);
        const keys = Object.keys(values);
        if (keys.length === 0) throw new Error('Empty extended record');
        const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`;
        inserted.push((await client.query<T>(sql, keys.map(key => values[key]))).rows[0]);
      }
      await client.query('COMMIT');
      return inserted;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  // ----------------------------------------------------------------------
  // Student Previous Academic Records
  // ----------------------------------------------------------------------
  async getPreviousRecordsForStudent(studentUserId: string): Promise<StudentPreviousAcademicRecord[]> {
    if (this.pg) {
      return this.pg.findAll<StudentPreviousAcademicRecord>(
        'student_previous_academic_records',
        'student_user_id = $1',
        [studentUserId]
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('student_previous_academic_records', 'student_user_id', studentUserId);
    return this.mem.findAll(
      'student_previous_academic_records',
      (r: StudentPreviousAcademicRecord) => r.student_user_id === studentUserId
    );
  }

  async insertPreviousRecord(
    data: Omit<StudentPreviousAcademicRecord, 'id' | 'created_at' | 'updated_at'>
  ): Promise<StudentPreviousAcademicRecord> {
    if (this.pg) {
      return this.pg.insert<StudentPreviousAcademicRecord>(
        'student_previous_academic_records',
        pickCols(data as Record<string, any>, PREV_RECORD_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('student_previous_academic_records', data, PREV_RECORD_COLS);
    return this.mem.insert('student_previous_academic_records', data) as StudentPreviousAcademicRecord;
  }

  async insertPreviousRecords(
    records: Array<Omit<StudentPreviousAcademicRecord, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<StudentPreviousAcademicRecord[]> {
    if (this.pg) return this.insertManyPostgres('student_previous_academic_records', records, PREV_RECORD_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('student_previous_academic_records', records, PREV_RECORD_COLS);
    const results: StudentPreviousAcademicRecord[] = [];
    for (const rec of records) {
      results.push(await this.insertPreviousRecord(rec));
    }
    return results;
  }

  // ----------------------------------------------------------------------
  // Student Achievements
  // ----------------------------------------------------------------------
  async getAchievementsForStudent(studentUserId: string): Promise<StudentAchievement[]> {
    if (this.pg) {
      const res = await this.pg.query<StudentAchievement>(
        `SELECT id, school_id, student_user_id, TO_CHAR(achievement_date, 'YYYY-MM-DD') AS achievement_date,
                title, category, level, award_position, description, attachment_url, created_at, updated_at
         FROM student_achievements WHERE student_user_id = $1`,
        [studentUserId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('student_achievements', 'student_user_id', studentUserId);
    return this.mem.findAll(
      'student_achievements',
      (r: StudentAchievement) => r.student_user_id === studentUserId
    );
  }

  async insertAchievement(
    data: Omit<StudentAchievement, 'id' | 'created_at' | 'updated_at'>
  ): Promise<StudentAchievement> {
    if (this.pg) {
      return this.pg.insert<StudentAchievement>(
        'student_achievements',
        pickCols(data as Record<string, any>, ACHIEVEMENT_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('student_achievements', data, ACHIEVEMENT_COLS);
    return this.mem.insert('student_achievements', data) as StudentAchievement;
  }

  async insertAchievements(
    records: Array<Omit<StudentAchievement, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<StudentAchievement[]> {
    if (this.pg) return this.insertManyPostgres('student_achievements', records, ACHIEVEMENT_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('student_achievements', records, ACHIEVEMENT_COLS);
    const results: StudentAchievement[] = [];
    for (const rec of records) {
      results.push(await this.insertAchievement(rec));
    }
    return results;
  }

  // ----------------------------------------------------------------------
  // Staff Qualifications
  // ----------------------------------------------------------------------
  async getQualificationsForStaff(staffUserId: string): Promise<StaffQualification[]> {
    if (this.pg) {
      return this.pg.findAll<StaffQualification>('staff_qualifications', 'staff_user_id = $1', [staffUserId]);
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('staff_qualifications', 'staff_user_id', staffUserId);
    return this.mem.findAll(
      'staff_qualifications',
      (r: StaffQualification) => r.staff_user_id === staffUserId
    );
  }

  async insertQualification(
    data: Omit<StaffQualification, 'id' | 'created_at' | 'updated_at'>
  ): Promise<StaffQualification> {
    if (this.pg) {
      return this.pg.insert<StaffQualification>(
        'staff_qualifications',
        pickCols(data as Record<string, any>, QUALIFICATION_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('staff_qualifications', data, QUALIFICATION_COLS);
    return this.mem.insert('staff_qualifications', data) as StaffQualification;
  }

  async insertQualifications(
    records: Array<Omit<StaffQualification, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<StaffQualification[]> {
    if (this.pg) return this.insertManyPostgres('staff_qualifications', records, QUALIFICATION_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('staff_qualifications', records, QUALIFICATION_COLS);
    const results: StaffQualification[] = [];
    for (const rec of records) {
      results.push(await this.insertQualification(rec));
    }
    return results;
  }

  // ----------------------------------------------------------------------
  // Staff Professional Experience
  // ----------------------------------------------------------------------
  async getExperiencesForStaff(staffUserId: string): Promise<StaffProfessionalExperience[]> {
    if (this.pg) {
      const res = await this.pg.query<StaffProfessionalExperience>(
        `SELECT id, school_id, staff_user_id, organization, designation,
                TO_CHAR(from_date, 'YYYY-MM-DD') AS from_date,
                TO_CHAR(to_date, 'YYYY-MM-DD') AS to_date,
                duration, responsibilities, experience_letter_url, remarks, created_at, updated_at
         FROM staff_professional_experience WHERE staff_user_id = $1`,
        [staffUserId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('staff_professional_experience', 'staff_user_id', staffUserId);
    return this.mem.findAll(
      'staff_professional_experience',
      (r: StaffProfessionalExperience) => r.staff_user_id === staffUserId
    );
  }

  async insertExperience(
    data: Omit<StaffProfessionalExperience, 'id' | 'created_at' | 'updated_at'>
  ): Promise<StaffProfessionalExperience> {
    if (this.pg) {
      return this.pg.insert<StaffProfessionalExperience>(
        'staff_professional_experience',
        pickCols(data as Record<string, any>, EXPERIENCE_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('staff_professional_experience', data, EXPERIENCE_COLS);
    return this.mem.insert('staff_professional_experience', data) as StaffProfessionalExperience;
  }

  async insertExperiences(
    records: Array<Omit<StaffProfessionalExperience, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<StaffProfessionalExperience[]> {
    if (this.pg) return this.insertManyPostgres('staff_professional_experience', records, EXPERIENCE_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('staff_professional_experience', records, EXPERIENCE_COLS);
    const results: StaffProfessionalExperience[] = [];
    for (const rec of records) {
      results.push(await this.insertExperience(rec));
    }
    return results;
  }

  // ----------------------------------------------------------------------
  // Staff Certifications
  // ----------------------------------------------------------------------
  async getCertificationsForStaff(staffUserId: string): Promise<StaffCertification[]> {
    if (this.pg) {
      const res = await this.pg.query<StaffCertification>(
        `SELECT id, school_id, staff_user_id, certification_name, issuing_organization,
                TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date,
                TO_CHAR(expiry_date, 'YYYY-MM-DD') AS expiry_date,
                credential_number, attachment_url, remarks, created_at, updated_at
         FROM staff_certifications WHERE staff_user_id = $1`,
        [staffUserId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('staff_certifications', 'staff_user_id', staffUserId);
    return this.mem.findAll(
      'staff_certifications',
      (r: StaffCertification) => r.staff_user_id === staffUserId
    );
  }

  async insertCertification(
    data: Omit<StaffCertification, 'id' | 'created_at' | 'updated_at'>
  ): Promise<StaffCertification> {
    if (this.pg) {
      return this.pg.insert<StaffCertification>(
        'staff_certifications',
        pickCols(data as Record<string, any>, CERTIFICATION_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('staff_certifications', data, CERTIFICATION_COLS);
    return this.mem.insert('staff_certifications', data) as StaffCertification;
  }

  async insertCertifications(
    records: Array<Omit<StaffCertification, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<StaffCertification[]> {
    if (this.pg) return this.insertManyPostgres('staff_certifications', records, CERTIFICATION_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('staff_certifications', records, CERTIFICATION_COLS);
    const results: StaffCertification[] = [];
    for (const rec of records) {
      results.push(await this.insertCertification(rec));
    }
    return results;
  }

  // ----------------------------------------------------------------------
  // Generic User Documents
  // ----------------------------------------------------------------------
  async getDocumentsForUser(userId: string): Promise<UserDocument[]> {
    if (this.pg) {
      const res = await this.pg.query<UserDocument>(
        `SELECT id, school_id, user_id, document_type, document_name, document_number,
                TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date,
                TO_CHAR(expiry_date, 'YYYY-MM-DD') AS expiry_date,
                file_url, file_name, file_size, mime_type, remarks, created_at, updated_at
         FROM user_documents WHERE user_id = $1`,
        [userId]
      );
      return res.rows;
    }
    if (isSupabaseDatabaseActive()) return this.cloudRows('user_documents', 'user_id', userId);
    return this.mem.findAll(
      'user_documents',
      (r: UserDocument) => r.user_id === userId
    );
  }

  async insertDocument(
    data: Omit<UserDocument, 'id' | 'created_at' | 'updated_at'>
  ): Promise<UserDocument> {
    if (this.pg) {
      return this.pg.insert<UserDocument>(
        'user_documents',
        pickCols(data as Record<string, any>, DOCUMENT_COLS)
      );
    }
    if (isSupabaseDatabaseActive()) return this.cloudInsert('user_documents', data, DOCUMENT_COLS);
    return this.mem.insert('user_documents', data) as UserDocument;
  }

  async insertDocuments(
    records: Array<Omit<UserDocument, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<UserDocument[]> {
    if (this.pg) return this.insertManyPostgres('user_documents', records, DOCUMENT_COLS);
    if (isSupabaseDatabaseActive()) return this.cloudInsertMany('user_documents', records, DOCUMENT_COLS);
    const results: UserDocument[] = [];
    for (const rec of records) {
      results.push(await this.insertDocument(rec));
    }
    return results;
  }
}

export const extendedRecordsRepository = new ExtendedRecordsRepository();
