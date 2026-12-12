// Run from the repository root with a clean CanvasTTY v2.0.0 checkout in base/.
// This is an opt-in live test. It never trusts a plugin service or runs downloaded code.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PluginManager} from '../base/src/main/services/PluginManager.ts';
const expected=JSON.parse(await readFile(new URL('../canvastty.plugin.json',import.meta.url),'utf8'));
const profile=await mkdtemp(join(tmpdir(),'roulette-showcase-'));
const manager=new PluginManager(profile);
try{
  await manager.load();
  const results=await manager.searchGithubPlugins('roulette');
  const tile=results.find(r=>r.fullName==='teo-nex/canvastty-plugin-roulette');
  assert.ok(tile,'Missing roulette search result');
  console.log('Search found',tile.fullName);
  assert.equal(tile.url,expected.homepage);
  const manifest=(await manager.previewManifests([tile.url])).get(tile.url);
  assert.equal(manifest?.name,'Canvas Roulette');
  assert.equal(manifest.version,expected.version);
  assert.equal(manifest.id,expected.id);
  const icon=(await manager.fetchPluginIcons([tile.url])).get(tile.url);
  assert.match(icon,/^data:image\/svg\+xml;base64,/);
  console.log('Showcase loaded',manifest.name,manifest.version,'and icon');
  const preview=await manager.previewInstall(tile.url);
  const item=await manager.install(preview.token,[]);
  assert.equal(item.sourceUrl,tile.url+'.git');
  assert.equal(item.enabled,true);
  assert.equal(item.nativeCodeTrusted,false);
  assert.equal(item.manifest.id,expected.id);
  assert.equal(item.manifest.version,expected.version);
  const card=item.manifest.contributions.find(c=>c.kind==='canvas-app'&&c.id==='wheel');
  assert.ok(card);
  const response=await manager.protocolResponse('canvastty-plugin://'+item.manifest.id+'/'+card.entry);
  assert.equal(response.status,200);
  assert.match(await response.text(),/id="spin"/);
  assert.equal((await manager.searchGithubPlugins('roulette')).some(r=>r.url===tile.url),false);
  console.log('Installed',card.title,'in a fresh profile. Entry loads, installed item hidden, native services off.');
}finally{
  await manager.dispose();
  await rm(profile,{recursive:true,force:true});
}
