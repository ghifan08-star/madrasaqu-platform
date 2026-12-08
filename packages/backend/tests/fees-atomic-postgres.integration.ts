import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getDatabaseClient, PostgresDatabaseClient } from '../src/db/client.js';
import { feesService } from '../src/services/fees.service.js';
const db=getDatabaseClient() as PostgresDatabaseClient;
after(async()=>{await db.close();});
if(process.env.MADRASAQU_LOCAL_PG_TEST!=='1'||!(db instanceof PostgresDatabaseClient))throw new Error('Isolated PostgreSQL required');
const id=()=>randomUUID();
test('payment/refund atomic rollback, retries, concurrent requests and tenant boundary',async()=>{
 const school=(await db.queryOne<any>('SELECT * FROM schools LIMIT 1'))!;
 const foreign=(await db.queryOne<any>('SELECT * FROM schools WHERE id<>$1 LIMIT 1',[school.id]))!;
 const actor=(await db.queryOne<any>('SELECT * FROM users WHERE school_id=$1 LIMIT 1',[school.id]))!;
 const student=actor;
 const branch=(await db.queryOne<any>('SELECT * FROM locations WHERE school_id=$1 LIMIT 1',[school.id]))!;
 const session=id(),cls=id(),section=id(),head=id(),demand=id();
 const key=id();
 const enrollment=id(),structure=id(),period=id();
 const competitors: any[]=[];
 await db.query('INSERT INTO academic_sessions(id,school_id,name,code,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6)',[session,school.id,'Test',key,'2026-01-01','2027-01-01']);
 await db.query('INSERT INTO classes(id,school_id,name,code,display_name) VALUES($1,$2,$3,$4,$5)',[cls,school.id,'Test',key,'Test']);
 await db.query('INSERT INTO sections(id,school_id,name,code) VALUES($1,$2,$3,$4)',[section,school.id,'Test',key]);
 await db.query('INSERT INTO fee_heads(id,school_id,code,name) VALUES($1,$2,$3,$4)',[head,school.id,key,'Test']);
 await db.query(`INSERT INTO student_fee_demands(id,demand_number,school_id,student_user_id,academic_session_id,location_id,class_id,section_id,fee_head_id,billing_period,due_date,original_amount,net_amount)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,100,100)`, [demand,key,school.id,student.id,session,branch.id,cls,section,head,key,'2027-01-01']);
 const payment={student_user_id:student.id,academic_session_id:session,location_id:branch.id,payment_date:'2026-12-08',payment_mode:'CASH' as const,transaction_reference:key,allocations:[{demand_id:demand,amount:60}]};
 try {
  await assert.rejects(feesService.collectPayment(foreign.id,payment,actor.id));
  const [one,two]=await Promise.all([feesService.collectPayment(school.id,payment,actor.id),feesService.collectPayment(school.id,payment,actor.id)]);
  assert.equal(one.payment.id,two.payment.id);
  assert.equal((await db.queryOne<any>('SELECT paid_amount FROM student_fee_demands WHERE id=$1',[demand]))!.paid_amount,'60.00');
  assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM fee_payment_allocations WHERE payment_id=$1',[one.payment.id]))!.n,'1');
  const second={...payment,transaction_reference:id(),allocations:[{demand_id:demand,amount:41}]};
  await assert.rejects(feesService.collectPayment(school.id,second,actor.id));
  assert.equal((await db.queryOne<any>('SELECT paid_amount FROM student_fee_demands WHERE id=$1',[demand]))!.paid_amount,'60.00');
  const refund={payment_id:one.payment.id,refund_amount:30,refund_mode:'CASH',reason:'Test',reference_no:id()};
  const [r1,r2]=await Promise.all([feesService.processRefund(school.id,refund,actor.id),feesService.processRefund(school.id,refund,actor.id)]);
  assert.equal(r1.refund.id,r2.refund.id);
  assert.equal((await db.queryOne<any>('SELECT paid_amount FROM student_fee_demands WHERE id=$1',[demand]))!.paid_amount,'30.00');
  await assert.rejects(feesService.processRefund(foreign.id,{...refund,reference_no:id()},actor.id));
  await assert.rejects(feesService.processRefund(school.id,{...refund,refund_amount:40,reference_no:id()},actor.id));
  assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM fee_refunds WHERE payment_id=$1',[one.payment.id]))!.n,'1');
  // Two distinct requests compete for the same remaining balance; only one may commit.
  competitors.push(...[10,10].map(()=>({...payment,transaction_reference:id(),allocations:[{demand_id:demand,amount:40}]})));
  const competing=await Promise.allSettled(competitors.map(p=>feesService.collectPayment(school.id,p,actor.id)));
  assert.equal(competing.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await db.queryOne<any>('SELECT paid_amount FROM student_fee_demands WHERE id=$1',[demand]))!.paid_amount,'70.00');
  // Fail the payment update after refund insertion: the refund row must roll back.
  await db.query(`CREATE OR REPLACE FUNCTION fee_test_refund_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='REFUNDED' THEN RAISE EXCEPTION 'injected refund failure'; END IF; RETURN NEW; END $$`);
  await db.query('DROP TRIGGER IF EXISTS fee_test_demand_fail ON student_fee_demands');
  await db.query('DROP FUNCTION IF EXISTS fee_test_demand_failure()');
  await db.query('DROP TRIGGER IF EXISTS fee_test_refund_fail ON fee_payments');
  await db.query('CREATE TRIGGER fee_test_refund_fail BEFORE UPDATE ON fee_payments FOR EACH ROW EXECUTE FUNCTION fee_test_refund_failure()');
  await assert.rejects(feesService.processRefund(school.id,{payment_id:competing.find(r=>r.status==='fulfilled')!.status==='fulfilled'?(competing.find(r=>r.status==='fulfilled') as any).value.payment.id:'',refund_amount:40,reason:'Test failure',reference_no:id(),refund_mode:'CASH'},actor.id));
  await db.query('DROP TRIGGER fee_test_refund_fail ON fee_payments');
  await db.query('DROP FUNCTION fee_test_refund_failure()');
  const adjustment={demand_id:demand,adjustment_type:'DISCOUNT' as const,amount:5,reason:'Test adjustment'};
  const adjusted=await feesService.applyAdjustment(school.id,adjustment,actor.id,'adjustment-action-one');
  const retryAdjustment=await feesService.applyAdjustment(school.id,adjustment,actor.id,'adjustment-action-one');
  assert.equal(adjusted.adjustment.id,retryAdjustment.adjustment.id);
  const secondAdjustment=await feesService.applyAdjustment(school.id,adjustment,actor.id,'adjustment-action-two');
  assert.notEqual(adjusted.adjustment.id,secondAdjustment.adjustment.id);
  assert.equal((await db.queryOne<any>('SELECT net_amount FROM student_fee_demands WHERE id=$1',[demand]))!.net_amount,'90.00');
  await assert.rejects(feesService.cancelDemand(school.id,demand,'Paid demand',actor.id));
  await db.query(`CREATE OR REPLACE FUNCTION fee_test_demand_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected demand failure'; END $$`);
  await db.query('CREATE TRIGGER fee_test_demand_fail BEFORE UPDATE ON student_fee_demands FOR EACH ROW EXECUTE FUNCTION fee_test_demand_failure()');
  await assert.rejects(feesService.applyAdjustment(school.id,{...adjustment,amount:6,reason:'New adjustment'},actor.id));
  await db.query('DROP TRIGGER fee_test_demand_fail ON student_fee_demands');
  await db.query('DROP FUNCTION fee_test_demand_failure()');
  assert.equal((await db.queryOne<any>('SELECT count(*) AS n FROM fee_demand_adjustments WHERE student_fee_demand_id=$1',[demand]))!.n,'2');
  await db.query('INSERT INTO student_academic_enrollments(id,school_id,student_user_id,academic_session_id,location_id,class_id,section_id,admission_number) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[enrollment,school.id,student.id,session,branch.id,cls,section,period]);
  await db.query('INSERT INTO fee_structures(id,school_id,academic_session_id,location_id,class_id,section_id,fee_head_id,amount) VALUES($1,$2,$3,$4,$5,$6,$7,25)',[structure,school.id,session,branch.id,cls,section,head]);
  const generation={academic_session_id:session,location_id:branch.id,class_id:cls,section_id:section,
   student_user_ids:[student.id],fee_structure_ids:[structure],billing_period:period,issue_date:'2026-12-08',due_date:'2027-01-01'};
  const generated=await feesService.generateDemands(school.id,generation,actor.id);
  assert.equal(generated.generated_count,1);
  const repeated=await feesService.generateDemands(school.id,generation,actor.id);
  assert.equal(repeated.generated_count,0);assert.equal(repeated.skipped_count,1);
  // Force the final receipt insert to fail: header, allocations and demand update must roll back.
  await db.query(`CREATE OR REPLACE FUNCTION fee_test_receipt_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.payment_id IS NOT NULL THEN RAISE EXCEPTION 'injected receipt failure'; END IF; RETURN NEW; END $$`);
  await db.query('DROP TRIGGER IF EXISTS fee_test_fail ON fee_receipts');
  await db.query('CREATE TRIGGER fee_test_fail BEFORE INSERT ON fee_receipts FOR EACH ROW EXECUTE FUNCTION fee_test_receipt_failure()');
  const failed={...payment,transaction_reference:id(),allocations:[{demand_id:demand,amount:10}]};
  await assert.rejects(feesService.collectPayment(school.id,failed,actor.id));
  assert.equal((await db.queryOne<any>('SELECT paid_amount FROM student_fee_demands WHERE id=$1',[demand]))!.paid_amount,'70.00');
 } finally {
  await db.query('DROP TRIGGER IF EXISTS fee_test_demand_fail ON student_fee_demands');
  await db.query('DROP FUNCTION IF EXISTS fee_test_demand_failure()');
  await db.query('DROP TRIGGER IF EXISTS fee_test_refund_fail ON fee_payments');
  await db.query('DROP FUNCTION IF EXISTS fee_test_refund_failure()');
  await db.query('DROP TRIGGER IF EXISTS fee_test_fail ON fee_receipts');
  await db.query('DROP FUNCTION IF EXISTS fee_test_receipt_failure()');
  await db.query('DELETE FROM fee_operation_requests WHERE school_id=$1',[school.id]);
  for(const candidate of competitors){
   await db.query('DELETE FROM fee_receipts WHERE payment_id IN (SELECT id FROM fee_payments WHERE transaction_reference=$1)',[candidate.transaction_reference]);
   await db.query('DELETE FROM fee_payment_allocations WHERE payment_id IN (SELECT id FROM fee_payments WHERE transaction_reference=$1)',[candidate.transaction_reference]);
   await db.query('DELETE FROM fee_payments WHERE transaction_reference=$1',[candidate.transaction_reference]);
  }
  await db.query('DELETE FROM fee_refunds WHERE school_id=$1 AND payment_id IN (SELECT id FROM fee_payments WHERE transaction_reference=$2)',[school.id,key]);
  await db.query('DELETE FROM fee_receipts WHERE school_id=$1 AND payment_id IN (SELECT id FROM fee_payments WHERE transaction_reference=$2)',[school.id,key]);
  await db.query('DELETE FROM fee_payment_allocations WHERE school_id=$1 AND payment_id IN (SELECT id FROM fee_payments WHERE transaction_reference=$2)',[school.id,key]);
  await db.query('DELETE FROM fee_payments WHERE school_id=$1 AND transaction_reference=$2',[school.id,key]);
  await db.query('DELETE FROM fee_demand_adjustments WHERE student_fee_demand_id=$1',[demand]);
  await db.query('DELETE FROM student_fee_demands WHERE id=$1 OR billing_period=$2',[demand,period]);
  await db.query('DELETE FROM fee_structures WHERE id=$1',[structure]);
  await db.query('DELETE FROM student_academic_enrollments WHERE id=$1',[enrollment]);
  await db.query('DELETE FROM fee_heads WHERE id=$1',[head]);
  await db.query('DELETE FROM sections WHERE id=$1',[section]);
  await db.query('DELETE FROM classes WHERE id=$1',[cls]);
  await db.query('DELETE FROM academic_sessions WHERE id=$1',[session]);
 }
});
