import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FeesRepository } from '../src/repositories/fees.repository.js';

test('ledger accepts PostgreSQL timestamps and retains refunded payments before refund debits', async () => {
  const repo = new FeesRepository() as any;
  repo.findDemands = async () => [{
    id: 'demand-1', status: 'PARTIALLY_PAID', issue_date: '2026-12-12',
    original_amount: 300000, demand_number: 'DEM-1', billing_period: 'December',
  }];
  repo.findAdjustments = async () => [{
    id: 'adjustment-1', student_fee_demand_id: 'demand-1', status: 'APPROVED',
    approved_at: new Date('2026-12-12T09:00:00.000Z'), adjustment_type: 'WAIVER',
    amount: 15000, reason: 'Fictional test',
  }];
  repo.findPayments = async () => [
    { status: 'REFUNDED', payment_date: '2026-12-12', payment_number: 'PAY-1', payment_mode: 'CASH', total_amount: 100000 },
    { status: 'PARTIALLY_REFUNDED', payment_date: '2026-12-12', payment_number: 'PAY-2', payment_mode: 'CASH', total_amount: 100000 },
  ];
  repo.findRefunds = async () => [
    { refund_date: '2026-12-12', refund_number: 'REF-1', reason: 'Fictional test', refund_amount: 110000 },
  ];

  const ledger = await repo.getStudentLedger('school-1', 'student-1');
  assert.equal(ledger.length, 5);
  assert.deepEqual(ledger.map(item => item.type), ['DEMAND', 'WAIVER', 'PAYMENT', 'PAYMENT', 'REFUND']);
  assert.equal(ledger[1].date, '2026-12-12');
  assert.equal(ledger.at(-1)?.balance, 195000);
});
