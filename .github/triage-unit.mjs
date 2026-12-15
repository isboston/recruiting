import vm from 'node:vm'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import test from 'node:test'
const read=f=>execFileSync('git',['show',process.argv[2]+':'+f],{encoding:'utf8'})
const pending=[],errors=[],deleted=[]
const axios={get:(path,options)=>new Promise((resolve,reject)=>pending.push({path,options,resolve,reject})),delete:async path=>deleted.push(path)}
const mocks={generateUrl:x=>x,showError:message=>errors.push(message),confirmDestructive:async()=>true}
const api=new vm.SourceTextModule(read('src/api.js'))
const view=new vm.SourceTextModule(read('src/views/TriageView.vue').split('<script>')[1].split('</script>')[0])
await view.link(name=>{
 if(name==='../api.js')return api
 const obj={default:name==='@nextcloud/axios'?axios:{},...mocks,useSidebarStore(){},useSessionStore(){},fromNow(){}}
 return new vm.SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)})
})
await view.evaluate()
const component=view.namespace.default
const make=()=>({...component.data(),...component.methods,t:(app,s)=>s,session:{refresh(){}}})
const result=(ids,hasMore=false)=>({data:{cards:ids.map(id=>({id})),page:100,hasMore}})
await test('two real cards, no envelope keys',async()=>{
 const x=make(),p=x.load();pending.shift().resolve(result([3,2]));await p;assert.deepEqual(x.candidates,[{id:3},{id:2}])
})
await test('empty inbox',async()=>{
 const x=make(),p=x.load();pending.shift().resolve(result([]));await p;assert.equal(x.candidates.length,0);assert.equal(x.hasMore,false)
})
await test('load more, remove the right ID, refresh from offset 0',async()=>{
 const x=make();let p=x.load();pending.shift().resolve(result([3,2],true));await p
 p=x.load(2);const request=pending.shift();request.resolve(result([1]));await p
 assert.equal(request.options.params.offset,2);assert.deepEqual(x.candidates.map(c=>c.id),[3,2,1]);assert.equal(x.hasMore,false)
 await x.remove(x.candidates[2]);assert.equal(deleted.pop(),'/apps/recruiting/api/candidates/1')
 const refresh=pending.shift();assert.equal(refresh.options.params.offset,0);refresh.resolve(result([3,2]));await new Promise(setImmediate);assert.equal(x.candidates.length,2)
})
await test('stale second page cannot overwrite a refresh',async()=>{
 const x=make(),p=x.load(100),q=x.load();const [first,second]=pending.splice(0);second.resolve(result([9]));await q;first.resolve(result([1]));await p
 assert.deepEqual(x.candidates,[{id:9}]);assert.equal(x.loading,false)
})
await test('failed second page can be retried',async()=>{
 const x=make();x.candidates=[{id:9}];x.hasMore=true;const p=x.load(1);pending.shift().reject(new Error());await p
 assert.equal(x.candidates.length,1);assert.equal(x.hasMore,true);assert.equal(x.loading,false);assert.equal(errors.length,1)
})
