import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getMemoryDbClient } from '../src/db/client.js';
import { userRepository } from '../src/repositories/user.repository.js';

test('email lookup respects school scope in memory test engine', async () => {
  const mem = getMemoryDbClient();
  const id = randomUUID();
  const schoolId = randomUUID();
  const email = `${id}@example.test`;
  mem.insert('users', { id, school_id: schoolId, user_type_id: randomUUID(), username: id,
    first_name: 'Pengguna', last_name: 'Uji', email, status: 'ACTIVE' });
  try {
    assert.equal(await userRepository.findByEmail(email, randomUUID()), null);
    assert.equal((await userRepository.findByEmail(email, schoolId))?.id, id);
  } finally {
    mem.delete('users', id);
  }
});
