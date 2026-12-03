import assert from 'node:assert/strict';
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
let cookie = ''; const created = []; let checks = 0;
async function request(path, method = 'GET', body, headers = {}) {
  const response = await fetch(base + path, { method, headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await response.json(); return { response, data };
}
const check = (condition, label) => { assert.ok(condition, label); checks++; console.log(`PASS ${label}`); };
try {
  let result = await request('/api/screenplays'); check(result.response.status === 401, 'unauthenticated API is protected');
  result = await request('/api/auth/login', 'POST', { password: process.env.TEST_PASSWORD || 'pitchraatalu' });
  check(result.response.status === 200, 'shared password login'); cookie = result.response.headers.get('set-cookie').split(';')[0];
  check(result.response.headers.get('set-cookie').includes('HttpOnly') && result.response.headers.get('set-cookie').includes('SameSite=lax'), 'session cookie flags');
  result = await request('/api/screenplays');check(result.response.headers.get('cache-control') === 'no-store', 'private API is not cached');
  check(result.data.every(s => !('document' in s)), 'listing contains metadata only');
  result = await request('/api/screenplays','POST',{title:'API verification draft'}); check(result.response.status === 201,'create screenplay'); const original=result.data; created.push(original.id);
  result = await request(`/api/screenplays/${original.id}`,'PATCH',{baseRevision:0,title:'API verified title'});check(result.response.status===200&&result.data.revision===1,'revision increments on save');
  result = await request(`/api/screenplays/${original.id}`,'PATCH',{baseRevision:0,title:'Stale write'});check(result.response.status===409,'stale revision is rejected');
  result = await request(`/api/screenplays/${original.id}`);check(result.data.title==='API verified title'&&result.data.titlePage.title==='API verified title','conflict preserves latest version and synchronized title');
  result = await request(`/api/screenplays/${original.id}`,'PATCH',{baseRevision:1,title:'Cross origin'},{Origin:'https://example.invalid'});check(result.response.status===403,'cross-origin mutation is rejected');
  result = await request(`/api/screenplays/${original.id}`,'PATCH',{baseRevision:1,document:{type:'doc',content:[{type:'script',attrs:{id:'bad'}}]}});check(result.response.status===400,'malformed document is rejected');
  result = await request(`/api/screenplays/${original.id}`,'PATCH',{baseRevision:1,title:'x'.repeat(2*1024*1024)});check(result.response.status===413,'oversized payload is rejected');
  result = await request(`/api/screenplays/${original.id}/duplicate`,'POST');created.push(result.data.id);check(result.response.status===201&&result.data.revision===0&&result.data.id!==original.id,'duplicate has independent identity and revision');
  result = await request(`/api/screenplays/${original.id}`,'DELETE',{baseRevision:0});check(result.response.status===409,'stale deletion is rejected');
  result = await request(`/api/screenplays/${original.id}`,'DELETE',{baseRevision:1});check(result.response.status===200,'soft deletion');
  result = await request(`/api/screenplays/${original.id}`);check(result.response.status===404,'deleted screenplay is hidden');
  console.log(`${checks} API checks passed.`);
} finally {
  for (const id of created) { const {response,data}=await request(`/api/screenplays/${id}`);if(response.ok)await request(`/api/screenplays/${id}`,'DELETE',{baseRevision:data.revision}); }
}
