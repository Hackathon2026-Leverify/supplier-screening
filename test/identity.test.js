// Real search results that used to be taken for the wrong company
import test from 'node:test';
import assert from 'node:assert/strict';
import { belongs, pick, placeOf, whoIs } from '../shared/identity.js';

const seyberts = whoIs({ name: 'Seyberts', url: 'https://seyberts.com', country: 'US', title: "Seybert's Billiards Supply - Break Away From The Competition", identity: { address: '702 East Chicago Road, Coldwater, MI, 49036', phone: '18773142837' } });
const r = (title, url = '', snippet = '') => ({ title, url, snippet });

test('namesakes are never accepted, even in the same town', () => {
  for (const x of [r('Seyberts Gas & Nat | BBB Business Profile', 'https://www.bbb.org/us/pa/cowansville/profile/gas-station/seyberts-gas-nat-0141', 'Phone: (724) 548-8003. Gas Station in Cowansville, PA.'), r('SEYBERTS AUTOMOTIVE SERVICES, INC. Company Profile | East Brady ...'), r("Seybert's Implement Sales & Service, Inc Company Profile | Coldwater ...", '', "contact details for Seybert's Implement Sales & Service, Inc of Coldwater, MI.")]) assert.notEqual(belongs(x, seyberts), 'yes', x.title);
  assert.equal(belongs(r('Kim Smith Jewelry'), seyberts), 'no');
});
test('the supplier is recognised by full name and town, phone or website', () => {
  assert.equal(belongs(r("Seybert's Billiard Supply | BBB Reviews", 'https://www.bbb.org/us/mi/coldwater/profile/billiard-supplies/seyberts-billiard-supply-0372'), seyberts), 'yes');
  assert.equal(belongs(r("Seybert's Billiard Supply Information - RocketReach", '', 'a Retail company located in Coldwater, Michigan'), seyberts), 'yes');
  assert.equal(belongs(r('Some listing', '', 'Call (877) 314-2837 today'), seyberts), 'yes');
  assert.equal(belongs(r('Overview', '', '(www.seyberts.com) location in Michigan'), seyberts), 'yes');
  assert.equal(belongs(r('X', '', 'notseyberts.com'), seyberts), 'no');
});
test('the proven result wins over an earlier lookalike', () => {
  const good = r("Seybert's Billiard Supply | BBB", 'https://bbb.org/us/mi/coldwater/profile/x'), p = pick([r('Seyberts Garage | BBB'), good], seyberts);
  assert.equal(p.hit, good); assert.equal(p.sure, true); assert.equal(pick([r('Seyberts Garage | BBB')], seyberts).sure, false);
});
test('the same name without an address is not proof', () => {
  const eg = whoIs({ name: 'Element Games', url: 'https://elementgames.co.uk', country: 'GB', identity: { legalName: 'Element Games Ltd' } });
  assert.equal(belongs(r('Element Games - Crunchbase Company Profile & Funding', 'https://crunchbase.com/organization/element-games', 'Element Games is a virtual reality game development company.'), eg), 'maybe');
});
test('town and postcode come out of US, UK and Dutch addresses', () => {
  assert.deepEqual(placeOf('702 East Chicago Road, Coldwater, MI, 49036'), ['49036', 'coldwater']);
  assert.ok(placeOf('Unit 4, Bird Hall Lane, Stockport, SK3 0XX, United Kingdom').includes('stockport'));
  assert.deepEqual(placeOf('Damrak 1, 1012 LG Amsterdam, Netherlands'), ['1012 lg', 'amsterdam']);
});
