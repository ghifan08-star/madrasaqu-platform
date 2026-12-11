import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
import { accessControlRepository } from '../src/repositories/access-control.repository.js';
import { getMemoryDbClient } from '../src/db/client.js';

test('teacher cannot list, search or open an unassigned student by direct ID', async () => {
  const app = createApp();
  const teacher = await authService.login('DPA-DEL-001', 'vikram.verma', 'password123');
  const studentType = await accessControlRepository.getUserTypeByCode('STUDENT', teacher.context.school_id);
  assert.ok(studentType);
  const id = randomUUID();
  const mem = getMemoryDbClient();
  mem.insert('users', { id, school_id: teacher.context.school_id, user_type_id: studentType.id,
    username: `private_${id}`, email: `private_${id}@example.invalid`, first_name: 'PrivateFixture', last_name: 'Student', status: 'ACTIVE' });
  mem.insert('student_profiles', { id: randomUUID(), school_id: teacher.context.school_id, user_id: id,
    admission_number: `PRIVATE-${id}` });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
  const call = async (path: string) => {
    const response = await fetch(base + path, { headers: { Authorization: `Bearer ${teacher.token}` } });
    return { status: response.status, body: await response.json() as any };
  };
  try {
    const list = await call('/people/students');
    assert.equal(list.status, 200);
    assert.ok(!list.body.data.some((row: any) => row.id === id));
    const search = await call('/people/search?q=PrivateFixture&kind=students');
    assert.equal(search.status, 200);
    assert.deepEqual(search.body.data, []);
    assert.equal((await call(`/users/${id}`)).status, 403);
    assert.equal((await call(`/people/users/${id}/profile`)).status, 403);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
