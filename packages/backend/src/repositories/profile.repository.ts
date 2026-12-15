// ========================================================================
// Profile Repository
// Specialized domain details linked to universal users.id
// Student Profiles, Staff Profiles, and Parent-Student Relationships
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
  StudentProfile,
  StaffProfile,
  ParentStudentRelationship,
  User,
} from '../types/index.js';
import { taxonomyRepository } from './taxonomy.repository.js';

export class ProfileRepository {
  private mem = getMemoryDbClient();

  private get pg(): PostgresDatabaseClient | null {
    if (isPostgresDatabaseActive()) {
      const client = getDatabaseClient();
      if (client instanceof PostgresDatabaseClient) return client;
    }
    return null;
  }

  // ----------------------------------------------------------------------
  // Student Profile
  // ----------------------------------------------------------------------
  async getStudentProfile(userId: string): Promise<StudentProfile | null> {
    if (this.pg) {
      return this.pg.queryOne<StudentProfile>(
        'SELECT * FROM student_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data } = await getSupabaseClient()!
        .from('student_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (data) return data as StudentProfile;
    }
    const list = this.mem.findAll('student_profiles', (row: StudentProfile) => row.user_id === userId);
    return list[0] || null;
  }

  async getStudentProfilesBySchool(schoolId: string): Promise<StudentProfile[]> {
    if (this.pg) {
      return this.pg.findAll<StudentProfile>('student_profiles', 'school_id = $1', [schoolId]);
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data } = await getSupabaseClient()!
        .from('student_profiles')
        .select('*')
        .eq('school_id', schoolId);
      if (data) return data as StudentProfile[];
    }
    return this.mem.findAll('student_profiles', (row: StudentProfile) => row.school_id === schoolId) as StudentProfile[];
  }

  async getStudentProfileByAdmissionNo(schoolId: string, admissionNo: string): Promise<StudentProfile | null> {
    if (this.pg) {
      return this.pg.queryOne<StudentProfile>(
        'SELECT * FROM student_profiles WHERE school_id = $1 AND LOWER(admission_number) = LOWER($2) LIMIT 1',
        [schoolId, admissionNo.trim()]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data } = await getSupabaseClient()!
        .from('student_profiles')
        .select('*')
        .eq('school_id', schoolId)
        .ilike('admission_number', admissionNo)
        .maybeSingle();
      if (data) return data as StudentProfile;
    }
    const list = this.mem.findAll(
      'student_profiles',
      (row: StudentProfile) => row.school_id === schoolId && row.admission_number?.toLowerCase() === admissionNo?.toLowerCase()
    );
    return list[0] || null;
  }

  async createStudentProfile(data: Omit<StudentProfile, 'id' | 'created_at' | 'updated_at'>): Promise<StudentProfile> {
    const payload = {
      user_id: data.user_id,
      school_id: data.school_id,
      admission_number: data.admission_number,
      admission_date: data.admission_date && data.admission_date.trim() ? data.admission_date : null,
      roll_number: data.roll_number || null,
      academic_session: data.academic_session || null,
      class_name: data.class_name || null,
      section_name: data.section_name || null,
      house: data.house || null,
      stream: data.stream || null,
      medium: data.medium || null,
      nationality: data.nationality || 'Indonesia',
      gender: data.gender || null,
      blood_group: data.blood_group || null,
      emergency_contact_name: data.emergency_contact_name || null,
      emergency_contact_phone: data.emergency_contact_phone || null,
    };

    if (this.pg) {
      try {
        return await this.pg.insert<StudentProfile>('student_profiles', payload);
      } catch (err: any) {
        if (err?.message?.includes('gender')) {
          const { gender: _ignored, ...withoutGender } = payload;
          return this.pg.insert<StudentProfile>('student_profiles', withoutGender);
        }
        throw err;
      }
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data: inserted, error } = await getSupabaseClient()!
        .from('student_profiles')
        .insert(payload)
        .select()
        .single();
      if (!error && inserted) {
        this.mem.getTable('student_profiles').set(inserted.id, inserted);
        return inserted as StudentProfile;
      }
      if (error) {
        console.error('[ProfileRepo] Supabase createStudentProfile error:', error);
      }
    }
    return this.mem.insert('student_profiles', data) as StudentProfile;
  }

  async updateStudentProfile(userId: string, updates: Partial<StudentProfile>): Promise<StudentProfile | null> {
    const cleanUpdates: Record<string, any> = {};
    const allowedCols = [
      'admission_number', 'admission_date', 'roll_number', 'academic_session',
      'class_name', 'section_name', 'house', 'stream', 'medium', 'nationality', 'gender', 'blood_group',
      'emergency_contact_name', 'emergency_contact_phone',
    ] as const;
    for (const key of allowedCols) {
      if ((updates as any)[key] !== undefined) {
        if (key === 'admission_date') {
          cleanUpdates[key] = updates.admission_date && String(updates.admission_date).trim() ? updates.admission_date : null;
        } else {
          cleanUpdates[key] = (updates as any)[key];
        }
      }
    }

    if (this.pg) {
      const existing = await this.getStudentProfile(userId);
      if (!existing) return null;
      if (Object.keys(cleanUpdates).length === 0) return existing;
      return this.pg.update<StudentProfile>('student_profiles', existing.id, cleanUpdates);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      await getSupabaseClient()!
        .from('student_profiles')
        .update({ ...cleanUpdates, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
    }
    const existing = await this.getStudentProfile(userId);
    if (!existing) return null;
    return this.mem.update('student_profiles', existing.id, updates) as StudentProfile | null;
  }

  // ----------------------------------------------------------------------
  // Staff Profile
  // ----------------------------------------------------------------------
  async getStaffProfile(userId: string): Promise<StaffProfile | null> {
    let profile: StaffProfile | null = null;
    if (this.pg) {
      profile = await this.pg.queryOne<StaffProfile>(
        'SELECT * FROM staff_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
    } else if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data } = await getSupabaseClient()!
        .from('staff_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (data) profile = data as StaffProfile;
    } else {
      const list = this.mem.findAll('staff_profiles', (row: StaffProfile) => row.user_id === userId);
      if (list.length > 0) profile = list[0] as StaffProfile;
    }
    if (!profile) return null;

    // Hydrate designation
    if (profile.designation_id) {
      const desig = await taxonomyRepository.findDesignationById(profile.designation_id, profile.school_id);
      if (desig) profile.designation = desig;
    }
    return profile;
  }

  async getStaffProfileByEmployeeCode(schoolId: string, employeeCode: string): Promise<StaffProfile | null> {
    if (!employeeCode) return null;
    if (this.pg) {
      return this.pg.queryOne<StaffProfile>(
        'SELECT * FROM staff_profiles WHERE school_id = $1 AND LOWER(employee_code) = LOWER($2) LIMIT 1',
        [schoolId, employeeCode.trim()]
      );
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data } = await getSupabaseClient()!
        .from('staff_profiles')
        .select('*')
        .eq('school_id', schoolId)
        .ilike('employee_code', employeeCode)
        .maybeSingle();
      if (data) return data as StaffProfile;
    }
    const list = this.mem.findAll(
      'staff_profiles',
      (row: StaffProfile) => row.school_id === schoolId && !!row.employee_code && row.employee_code.toLowerCase() === employeeCode.toLowerCase()
    );
    return list[0] || null;
  }

  async createStaffProfile(data: Omit<StaffProfile, 'id' | 'created_at' | 'updated_at'>): Promise<StaffProfile> {
    const payload = {
      user_id: data.user_id,
      school_id: data.school_id,
      employee_code: data.employee_code,
      designation_id: data.designation_id || null,
      department: data.department || null,
      joining_date: data.joining_date && data.joining_date.trim() ? data.joining_date : null,
      qualification: data.qualification || null,
      experience_years: data.experience_years ?? 0,
      emergency_contact_name: data.emergency_contact_name || null,
      emergency_contact_phone: data.emergency_contact_phone || null,
    };

    if (this.pg) {
      return this.pg.insert<StaffProfile>('staff_profiles', payload);
    }
    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      const { data: inserted, error } = await getSupabaseClient()!
        .from('staff_profiles')
        .insert(payload)
        .select()
        .single();
      if (!error && inserted) {
        this.mem.getTable('staff_profiles').set(inserted.id, inserted);
        return inserted as StaffProfile;
      }
    }
    return this.mem.insert('staff_profiles', data) as StaffProfile;
  }

  async updateStaffProfile(userId: string, updates: Partial<StaffProfile>): Promise<StaffProfile | null> {
    const cleanUpdates: Record<string, any> = {};
    const allowedCols = [
      'employee_code', 'designation_id', 'department', 'joining_date',
      'qualification', 'experience_years', 'emergency_contact_name', 'emergency_contact_phone',
    ] as const;
    for (const key of allowedCols) {
      if ((updates as any)[key] !== undefined) {
        if (key === 'joining_date') {
          cleanUpdates[key] = updates.joining_date && String(updates.joining_date).trim() ? updates.joining_date : null;
        } else {
          cleanUpdates[key] = (updates as any)[key];
        }
      }
    }

    if (this.pg) {
      const existing = await this.getStaffProfile(userId);
      if (!existing) return null;
      if (Object.keys(cleanUpdates).length === 0) return existing;
      return this.pg.update<StaffProfile>('staff_profiles', existing.id, cleanUpdates);
    }

    if (isSupabaseDatabaseActive() && getSupabaseClient()) {
      await getSupabaseClient()!
        .from('staff_profiles')
        .update({ ...cleanUpdates, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
    }
    const existing = await this.getStaffProfile(userId);
    if (!existing) return null;
    return this.mem.update('staff_profiles', existing.id, updates) as StaffProfile | null;
  }

  // ----------------------------------------------------------------------
  // Parent-Student Relationships
  // ----------------------------------------------------------------------
  async getParentsForStudent(studentUserId: string): Promise<Array<{ user: User; parent: User; relationship_type: string; is_emergency_contact: boolean }>> {
    if (this.pg) {
      const res = await this.pg.query<User & { relationship_type: string; is_emergency_contact: boolean }>(
        `SELECT u.*, psr.relationship_type, psr.is_emergency_contact
         FROM parent_student_relationships psr
         JOIN users u ON u.id = psr.parent_user_id
         WHERE psr.student_user_id = $1 AND u.deleted_at IS NULL
         ORDER BY u.first_name ASC, u.last_name ASC`,
        [studentUserId]
      );
      return res.rows.map(row => {
        const { relationship_type, is_emergency_contact, ...userFields } = row;
        const parentUser = userFields as unknown as User;
        return { user: parentUser, parent: parentUser, relationship_type, is_emergency_contact };
      });
    }

    const mappings = this.mem.findAll(
      'parent_student_relationships',
      (row: ParentStudentRelationship) => row.student_user_id === studentUserId
    );
    const result: Array<{ user: User; parent: User; relationship_type: string; is_emergency_contact: boolean }> = [];
    for (const m of mappings) {
      const parentUser = this.mem.findById('users', m.parent_user_id) as User | null;
      if (parentUser && !parentUser.deleted_at) {
        result.push({
          user: parentUser,
          parent: parentUser,
          relationship_type: m.relationship_type,
          is_emergency_contact: m.is_emergency_contact,
        });
      }
    }
    return result;
  }

  async getChildrenForParent(parentUserId: string): Promise<Array<{ user: User; child: User; relationship_type: string; is_emergency_contact: boolean }>> {
    if (this.pg) {
      const res = await this.pg.query<User & { relationship_type: string; is_emergency_contact: boolean }>(
        `SELECT u.*, psr.relationship_type, psr.is_emergency_contact
         FROM parent_student_relationships psr
         JOIN users u ON u.id = psr.student_user_id
         WHERE psr.parent_user_id = $1 AND u.deleted_at IS NULL
         ORDER BY u.first_name ASC, u.last_name ASC`,
        [parentUserId]
      );
      return res.rows.map(row => {
        const { relationship_type, is_emergency_contact, ...userFields } = row;
        const studentUser = userFields as unknown as User;
        return { user: studentUser, child: studentUser, relationship_type, is_emergency_contact: is_emergency_contact || false };
      });
    }

    const mappings = this.mem.findAll(
      'parent_student_relationships',
      (row: ParentStudentRelationship) => row.parent_user_id === parentUserId
    );
    const result: Array<{ user: User; child: User; relationship_type: string; is_emergency_contact: boolean }> = [];
    for (const m of mappings) {
      const studentUser = this.mem.findById('users', m.student_user_id) as User | null;
      if (studentUser && !studentUser.deleted_at) {
        result.push({
          user: studentUser,
          child: studentUser,
          relationship_type: m.relationship_type,
          is_emergency_contact: m.is_emergency_contact || false,
        });
      }
    }
    return result;
  }

  async linkParentStudent(
    schoolId: string,
    parentUserId: string,
    studentUserId: string,
    relationshipType: string,
    isEmergencyContact = true
  ): Promise<ParentStudentRelationship> {
    if (this.pg) {
      const members = await this.pg.queryOne<{ count: number }>(
        `SELECT count(*)::int AS count FROM users
         WHERE school_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL`,
        [schoolId, [parentUserId, studentUserId]]
      );
      if (members?.count !== 2) throw new Error('Parent and student must belong to the same school');
      const row = await this.pg.queryOne<ParentStudentRelationship>(
        `INSERT INTO parent_student_relationships (school_id, parent_user_id, student_user_id, relationship_type, is_emergency_contact)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (parent_user_id, student_user_id) DO UPDATE
         SET relationship_type = EXCLUDED.relationship_type,
             is_emergency_contact = EXCLUDED.is_emergency_contact
         RETURNING *`,
        [schoolId, parentUserId, studentUserId, relationshipType, isEmergencyContact]
      );
      return row!;
    }

    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Parent relationship storage unavailable');
      const { data: members, error: memberError } = await client.from('users')
        .select('id').eq('school_id', schoolId).in('id', [parentUserId, studentUserId]).is('deleted_at', null);
      if (memberError || members?.length !== 2) throw new Error('Parent and student must belong to the same school');
      const { data, error } = await client.from('parent_student_relationships').upsert({
        school_id: schoolId, parent_user_id: parentUserId, student_user_id: studentUserId,
        relationship_type: relationshipType, is_emergency_contact: isEmergencyContact,
      }, { onConflict: 'parent_user_id,student_user_id' }).select().single();
      if (error || !data) throw new Error(error?.message || 'Parent relationship storage unavailable');
      return data as ParentStudentRelationship;
    }

    const parent = this.mem.findById('users', parentUserId) as User | null;
    const student = this.mem.findById('users', studentUserId) as User | null;
    if (!parent || !student || parent.school_id !== schoolId || student.school_id !== schoolId || parent.deleted_at || student.deleted_at) {
      throw new Error('Parent and student must belong to the same school');
    }

    const existing = this.mem.findAll(
      'parent_student_relationships',
      (row: ParentStudentRelationship) => row.parent_user_id === parentUserId && row.student_user_id === studentUserId
    );
    if (existing.length > 0) {
      return this.mem.update('parent_student_relationships', existing[0].id, {
        relationship_type: relationshipType,
        is_emergency_contact: isEmergencyContact,
      }) as ParentStudentRelationship;
    }
    return this.mem.insert('parent_student_relationships', {
      school_id: schoolId,
      parent_user_id: parentUserId,
      student_user_id: studentUserId,
      relationship_type: relationshipType,
      is_emergency_contact: isEmergencyContact,
    }) as ParentStudentRelationship;
  }

  async unlinkParentStudent(schoolId: string, parentUserId: string, studentUserId: string): Promise<boolean> {
    if (this.pg) {
      const count = await this.pg.execute(
        'DELETE FROM parent_student_relationships WHERE school_id = $1 AND parent_user_id = $2 AND student_user_id = $3',
        [schoolId, parentUserId, studentUserId]
      );
      return count > 0;
    }

    if (isSupabaseDatabaseActive()) {
      const client = getSupabaseClient();
      if (!client) throw new Error('Parent relationship storage unavailable');
      const { data, error } = await client.from('parent_student_relationships')
        .delete().eq('school_id', schoolId).eq('parent_user_id', parentUserId)
        .eq('student_user_id', studentUserId).select('id');
      if (error) throw new Error('Parent relationship storage unavailable');
      return (data?.length || 0) > 0;
    }

    const existing = this.mem.findAll(
      'parent_student_relationships',
      (row: ParentStudentRelationship) => row.school_id === schoolId && row.parent_user_id === parentUserId && row.student_user_id === studentUserId
    );
    if (existing.length > 0) {
      return this.mem.delete('parent_student_relationships', existing[0].id);
    }
    return false;
  }
}

export const profileRepository = new ProfileRepository();
