import test from 'node:test';
import assert from 'node:assert/strict';
import {planCanvasAutoSort} from '../src/renderer/src/features/workspace/canvasAutoSort.ts';
import {canvasAutoSortUndoTargets,canvasAutoSortScope} from '../src/renderer/src/features/workspace/canvasAutoSortScope.ts';
const id=s=>'terminal:'+s;
const box=(x,y,width=680,height=430)=>({position:{x,y},size:{width,height}});
const reading=map=>[...map].sort((a,b)=>a[1].position.y-b[1].position.y || a[1].position.x-b[1].position.x).map(([k])=>k);
const overlap=(a,b)=>a.position.x<b.position.x+b.size.width && b.position.x<a.position.x+a.size.width && a.position.y<b.position.y+b.size.height && b.position.y<a.position.y+a.size.height;
test('explicit all-terminal selection includes offscreen and in-region terminals only, undo preserves other cards',()=>{
  const all=Array.from({length:13},(_,i)=>({id:id(i),kind:'terminal',bounds:box(1020*i,220)}));
  const other=[{id:'plugin:wheel',kind:'plugin',bounds:box(0,0)},{id:'browser:b',kind:'browser',bounds:box(711,520)}];
  const region=box(0,0,2000,1100);
  const scope=canvasAutoSortScope([...all,...other],new Set(all.map(x=>x.id)),[region]);
  assert.deepEqual(scope,all.map(x=>x.id));
  const bounds=new Map([...all,...other].map(x=>[x.id,x.bounds]));
  const plan=planCanvasAutoSort(scope,bounds,[],id,'grid',{shuffleGrid:true,avoid:[region]});
  assert.equal(plan.after.size,13);
  assert.deepEqual(canvasAutoSortUndoTargets({mode:'grid',...plan},plan.after),plan.before);
  for(const [,r] of plan.after)for(const obstacle of [region,...other.map(x=>x.bounds)])assert.ok(!overlap(r,obstacle));
});
test('shuffled native grid has no unchanged ranks on 1,000 repeated sorts with mixed window sizes',()=>{
  for(const n of [2,3,10,11,13,16,20,24,29,44]){
    let bounds=new Map(Array.from({length:n},(_,i)=>[id(i),box(i*850,0,601+i%3*50,405+i%4*40)]));
    for(let k=0;k<100;k++){
      const before=reading(bounds);
      const plan=planCanvasAutoSort(before,bounds,[],id,'grid',{shuffleGrid:true,snapToGrid:true});
      const after=reading(plan.after);
      assert.equal(after.length,n);
      assert.ok(before.every((key,i)=>after[i]!==key));
      const cols=Math.ceil(Math.sqrt(n));
      for(const [i,key] of after.entries()){
        const b=plan.after.get(key);
        assert.deepEqual(b.size,bounds.get(key).size);
        assert.equal(b.position.x,plan.after.get(after[i%cols]).position.x);
        assert.equal(b.position.y,plan.after.get(after[i-i%cols]).position.y);
        assert.ok(!after.slice(i+1).some(next=>overlap(b,plan.after.get(next))));
      }
      bounds=plan.after;
    }
  }
});
