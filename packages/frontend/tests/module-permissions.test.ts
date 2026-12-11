import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasModuleAccess } from '../src/components/layout/modulePermissions.js';

const grants = (codes: string[]) => (code: string) => codes.includes(code);

test('academic class permission cannot open unrelated domain modules', () => {
  const classOnly = grants(['classes.view']);
  for (const module of ['fee_dashboard', 'exam_dashboard', 'communication_dashboard', 'transport_dashboard', 'student_attendance', 'timetable_config']) {
    assert.equal(hasModuleAccess(module, classOnly), false, module);
  }
  assert.equal(hasModuleAccess('fee_dashboard', grants(['fees.read'])), true);
  assert.equal(hasModuleAccess('exam_dashboard', grants(['exams.read'])), true);
  assert.equal(hasModuleAccess('communication_dashboard', grants(['communication.read'])), true);
  assert.equal(hasModuleAccess('transport_dashboard', grants(['transport.vehicle.view'])), true);
});

test('sensitive workspace requires all entry permissions, including persisted tab aliases', () => {
  assert.equal(hasModuleAccess('fee-collection', grants(['fees.read'])), false);
  assert.equal(hasModuleAccess('fee-collection', grants(['fees.read', 'fees.payments.create'])), true);
  assert.equal(hasModuleAccess('exam_reports', grants(['exams.reports.export'])), false);
  assert.equal(hasModuleAccess('exam_reports', grants(['exams.read', 'exams.reports.export'])), true);
  assert.equal(hasModuleAccess('fee_collection', grants([]), true), true);
  assert.equal(hasModuleAccess('communication_inbox', grants([])), true);
});
