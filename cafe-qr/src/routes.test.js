import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCafeRoute, customerMenuUrl } from './routes.js';
test('QR links open only a named cafe and numbered table', () => {
  assert.deepEqual(parseCafeRoute('/menu/blue-cup/7', ''), {role:'customer', cafe:'blue-cup', table:7, valid:true});
  assert.equal(customerMenuUrl('https://example.test','blue-cup',7),'https://example.test/menu/blue-cup/7');
});
test('owner route is separate and malformed table paths are rejected', () => {
  assert.equal(parseCafeRoute('/owner','').role,'owner');
  assert.equal(parseCafeRoute('/','').role,'landing');
  assert.equal(parseCafeRoute('/','?table=3').role,'landing');
  assert.equal(parseCafeRoute('/menu/blue-cup/0','').valid,false);
  assert.equal(parseCafeRoute('/menu/blue-cup/301','').valid,false);
  assert.equal(parseCafeRoute('/menu/blue-cup/300','').valid,true);
});
