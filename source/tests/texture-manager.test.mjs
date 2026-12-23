import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skyKey,skyManager,panelCache,imageCache} from '../src/texture-manager.mjs';
import {releaseTrees} from '../src/truck-geometry.mjs';
import * as THREE from '../src/vendor/three.module.js';

test('céus compartilhados têm arquivos idênticos',()=>{
 for(const region of ['ipes','vale','circuito','porto'])for(const night of [false,true]){
  const read=key=>readFileSync('public/assets/fundo-'+key+'.svg');
  assert.deepEqual(read(skyKey(region,night)),read(region+'-'+(night?'noite':'dia')));
 }
});
test('troca de céu libera o anterior e ignora erro atrasado',()=>{
 const scene={},loads=[];
 const skies=skyManager({load(url,a,b,error){
  const texture={error,disposed:0,dispose(){this.disposed++}};
  loads.push(texture);return texture;
 }},scene,'https://example.org/Carga-pesada/');
 assert.equal(loads.length,0);
 skies.show('ipes',false,'dia');skies.show('vale',false,'dia');
 assert.equal(loads.length,1);
 skies.show('porto',true,'noite');
 loads[0].error();
 assert.equal(scene.background,loads[1]);
 loads[1].error();skies.clear();
 assert.equal(scene.background,'noite');
 assert.deepEqual(loads.map(t=>t.disposed),[1,1]);
});
test('duas laterais reutilizam a textura e o descarte ocorre uma vez',()=>{
 const get=panelCache(()=>new THREE.Texture()),root=new THREE.Group();
 const side=get('onca',{},6,2,'cover');
 let disposed=0;side.addEventListener('dispose',()=>disposed++);
 for(let i=0;i<2;i++){
  const map=get('onca',{},6,2,'cover');
  assert.equal(map,side);
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({map})));
 }
 assert.notEqual(side,get('onca',{},2,2,'cover'));
 assert.notEqual(side,get('onca',{},6,2,'contain'));
 releaseTrees([root]);assert.equal(disposed,1);
});
test('imagens simultâneas, limite por uso e nova tentativa após erro',async()=>{
 let calls=0;
 const cache=imageCache(id=>{if(++calls===1)throw Error('offline');return {id}},2);
 await assert.rejects(cache.get('a'));
 const [a,b]=await Promise.all([cache.get('a'),cache.get('a')]);
 assert.equal(a,b);
 const old=await cache.get('b');await cache.get('a');await cache.get('c');
 assert.equal(await cache.get('a'),a);
 assert.notEqual(await cache.get('b'),old);
 assert.equal(calls,5);
});
