import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { userRepository } from '../src/repositories/user.repository.js';
import { getMemoryDbClient } from '../src/db/client.js';
import { createApp } from '../src/app.js';

test('userRepository.findById and findByUsername resolve non-seed UUIDs with tenant isolation and soft-delete', async () => {
  createApp();
  const mem = getMemoryDbClient();
  const schoolA = 'a0000000-0000-0000-0000-000000000001';
  const schoolB = 'b0000000-0000-0000-0000-000000000001';
  const studentType = (mem.findAll('user_types', (t: any) => t.code === 'STUDENT') as any[])[0];
  const staffType = (mem.findAll('user_types', (t: any) => t.code === 'STAFF') as any[])[0];

  const nonSeedStudentId = crypto.randomUUID();
  const nonSeedStaffId = crypto.randomUUID();
  const now = new Date().toISOString();

  mem.getTable('users').set(nonSeedStudentId, {
    id: nonSeedStudentId,
    school_id: schoolA,
    user_type_id: studentType.id,
    username: `siswa.reg.${nonSeedStudentId.slice(0, 6)}`,
    email: `siswa.${nonSeedStudentId.slice(0, 6)}@example.invalid`,
    first_name: 'Siswa',
    last_name: 'Regression',
    status: 'ACTIVE',
    created_at: now,
    updated_at: now,
  });

  mem.getTable('users').set(nonSeedStaffId, {
    id: nonSeedStaffId,
    school_id: schoolA,
    user_type_id: staffType.id,
    username: `staff.reg.${nonSeedStaffId.slice(0, 6)}`,
    email: `staff.${nonSeedStaffId.slice(0, 6)}@example.invalid`,
    first_name: 'Pegawai',
    last_name: 'Regression',
    status: 'ACTIVE',
    created_at: now,
    updated_at: now,
  });

  const foundStu = await userRepository.findById(nonSeedStudentId, schoolA);
  assert.equal(foundStu?.id, nonSeedStudentId);
  assert.equal(await userRepository.findById(nonSeedStudentId, schoolB), null);

  const foundStaff = await userRepository.findByUsername(`staff.reg.${nonSeedStaffId.slice(0, 6)}`, schoolA);
  assert.equal(foundStaff?.id, nonSeedStaffId);
  assert.equal(await userRepository.findByUsername(`staff.reg.${nonSeedStaffId.slice(0, 6)}`, schoolB), null);

  mem.softDelete('users', nonSeedStudentId);
  assert.equal(await userRepository.findById(nonSeedStudentId, schoolA), null);
});
