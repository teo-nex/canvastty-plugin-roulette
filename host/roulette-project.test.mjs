import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rename, rm, symlink, realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rouletteProject} from '../src/main/services/RouletteProject.ts';

async function fixture(t){
  const root=await realpath(await mkdtemp(join(tmpdir(),'project-picker-')));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const folder=join(root,'new-project');
  await mkdir(folder);
  const hits=[];
  const ui={choose:async()=>folder,approve:async()=>true,trash:async p=>hits.push(p),protectedPaths:[root]};
  const op=rouletteProject(ui);
  async function choose(){
    await op('choose');
    for(let i=0;i<100;i++){
      const state=await op('status');
      if(!state.choosing)return state;
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    assert.fail('Picker did not settle');
  }
  return {root,folder,hits,ui,op,choose};
}
test('only the folder from the picker may be consumed, precisely once',async t=>{
  const {folder,hits,op,choose}=await fixture(t);
  assert.deepEqual(await op('consume'),{moved:false});
  assert.equal((await choose()).name,'new-project');
  const results=await Promise.all([op('consume'),op('consume')]);
  assert.equal(results.filter(r=>r.moved).length,1);
  assert.deepEqual(hits,[folder]);
  assert.equal((await op('status')).name,'');
});
test('rejects replacement, symbolic link and protected root',async t=>{
  const {root,folder,hits,ui,op,choose}=await fixture(t);
  await choose();
  await rename(folder,folder+'-old');await mkdir(folder);
  await assert.rejects(op('consume'));
  await symlink(folder,folder+'-link',process.platform==='win32'?'junction':'dir');
  ui.choose=async()=>folder+'-link';
  assert.equal((await choose()).name,'');
  ui.choose=async()=>root;
  assert.equal((await choose()).name,'');
  assert.deepEqual(hits,[]);
});
test('cancel, reset and timeout remove consent; no retry on failed trash',async t=>{
  const {ui,hits,op,choose}=await fixture(t);
  await choose();await op('clear');assert.equal((await op('consume')).moved,false);
  ui.approve=async()=>false;assert.equal((await choose()).name,'');
  ui.approve=async()=>true;await choose();
  const later=Date.now()+3601000;
  t.mock.method(Date,'now',()=>later);
  assert.equal((await op('consume')).moved,false);
  await choose();
  ui.trash=async()=>{throw Error('refused')};
  await assert.rejects(op('consume'));
  assert.equal((await op('consume')).moved,false);
  assert.deepEqual(hits,[]);
});
