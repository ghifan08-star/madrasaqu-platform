import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { getMemoryDbClient } from '../src/db/client.js';
import { seedInMemoryDatabase } from '../src/db/seed.js';
import { admissionsService } from '../src/services/admissions.service.js';
import { peopleService } from '../src/services/people.service.js';
import { inventoryService } from '../src/services/inventory.service.js';
import { inventoryRepository } from '../src/repositories/inventory.repository.js';
import { assetService } from '../src/services/asset.service.js';
import { assetRepository } from '../src/repositories/asset.repository.js';
const mem=getMemoryDbClient();

test('PPDB conversion rolls back student when application update fails',async()=>{
 mem.clear();seedInMemoryDatabase();
 const school=mem.findAll('schools')[0], user=mem.findAll('users',u=>u.school_id===school.id)[0];
 const session=mem.findAll('academic_sessions',s=>s.school_id===school.id)[0];
 const cls=mem.findAll('classes',c=>c.school_id===school.id)[0];
 const section=mem.findAll('sections',s=>s.school_id===school.id)[0];
 const loc=mem.findAll('locations',l=>l.school_id===school.id)[0];
 const applicationId=randomUUID();
 mem.insert('admission_applications',{id:applicationId,school_id:school.id,academic_session_id:session.id,class_id:cls.id,section_id:section.id,status:'APPROVED',student_first_name:'Atomic',student_last_name:'Test',date_of_birth:'2015-01-01',gender:'MALE',primary_contact_email:'atomic@example.invalid'});
 const context:any={user_id:user.id,school_id:school.id,active_location_id:loc.id,is_super_admin:false};
 const before=mem.findAll('users').length;
 const repository=(await import('../src/repositories/admissions.repository.js')).admissionsRepository;
 const original=repository.updateApplication.bind(repository);
 (repository as any).updateApplication=async()=>{throw new Error('injected application failure');};
 try {await assert.rejects(admissionsService.convertApplicationToStudent(school.id,applicationId,{section_id:section.id,location_id:loc.id},context));}
 finally {(repository as any).updateApplication=original;}
 assert.equal(mem.findAll('users').length,before);
 assert.equal(mem.findById('admission_applications',applicationId).status,'APPROVED');
});

test('stock ledger failure restores stock and receipt in Demo memory',async()=>{
 mem.clear();seedInMemoryDatabase();
 const stock=mem.findAll('inventory_stock')[0];assert.ok(stock);
 const before=stock.quantity, count=mem.findAll('inventory_stock_in').length;
 const original=inventoryRepository.recordLedger.bind(inventoryRepository);
 (inventoryRepository as any).recordLedger=async()=>{throw new Error('injected ledger failure');};
 try {await assert.rejects(inventoryService.createStockIn(stock.school_id,stock.location_id,mem.findAll('users')[0].id,{items:[{sku_id:stock.sku_id,quantity:2,unit_cost:1}]}));}
 finally {(inventoryRepository as any).recordLedger=original;}
 assert.equal(mem.findById('inventory_stock',stock.id).quantity,before);
 assert.equal(mem.findAll('inventory_stock_in').length,count);
});

test('asset movement rolls back when asset master update fails in Demo memory',async()=>{
 mem.clear();seedInMemoryDatabase();
 const asset=mem.findAll('assets')[0];assert.ok(asset);
 const location=mem.findAll('locations',l=>l.school_id===asset.school_id&&l.id!==asset.current_location_id)[0];assert.ok(location);
 const count=mem.findAll('asset_movements').length;
 const original=assetRepository.updateAsset.bind(assetRepository);
 (assetRepository as any).updateAsset=async()=>{throw new Error('injected asset update failure');};
 try {await assert.rejects(assetService.transferAsset(asset.school_id,{asset_id:asset.id,to_location_id:location.id,reason:'Test'}));}
 finally {(assetRepository as any).updateAsset=original;}
 assert.equal(mem.findAll('asset_movements').length,count);
 assert.equal(mem.findById('assets',asset.id).current_location_id,asset.current_location_id);
});
