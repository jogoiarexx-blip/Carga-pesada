// Optional regional art-truck contests. Only installed equipment counts; previews are never judged.
import {normalizeDecoration} from './decoration.mjs';
import {PARTS,ownedParts,LEGACY_VARIANT_COUNT} from './parts-catalog.mjs';
import {expandedContract} from './santa-brava.mjs';
export const FESTIVALS=Object.freeze([
 {id:'inox',name:'Encontro Inox dos Ipês',region:'Vila dos Ipês',requires:'m02',kind:'classic',reward:1400,part:'wheelCovers:3',trophy:'Taça Inox'},
 {id:'arte',name:'Mostra Arte do Cais',region:'Porto Salgueiro',requires:'m09',kind:'art',reward:2200,part:'frontGarnish:3',trophy:'Taça do Artista'},
 {id:'luzes',name:'Festival das Luzes',region:'Serra do Rio Grande',requires:'m14',kind:'night',reward:3200,part:'rearLampDeck:3',trophy:'Estrela Dekotora'}
]);
export const CUP=Object.freeze({name:'Copa Santa Brava',rounds:['m04','m14','m24'],reward:4800,part:'cabTopper:3',trophy:'Coroa da Estrada'});
export const FESTIVAL_MEDALS=['','Bronze','Prata','Ouro'];
export function festivalState(raw){
 const best={},claimed={};
 for(const e of FESTIVALS){
  const n=raw?.best?.[e.id];if(Number.isFinite(n)&&n>=0&&n<=100)best[e.id]=Math.floor(n);
  const rank=raw?.claimed?.[e.id];if([1,2,3].includes(rank)&&rank<=medalFor(best[e.id]||0))claimed[e.id]=rank;
 }
 const rounds=CUP.rounds.filter(id=>Array.isArray(raw?.rounds)&&raw.rounds.includes(id));
 return {version:1,best,claimed,rounds,cupClaimed:rounds.length===CUP.rounds.length&&raw?.cupClaimed===true};
}
export function festivalUnlocked(save,event){return !!event&&save.campaign.completed.includes(event.requires);}
const groups={classic:['wheelCovers','mirrorCovers','visor','bumper','skirts','frontGarnish','exhaust','trim','rearBumper','rearPillars'],night:['roofSpots','underglow','sideLights','roofRim','cabSign','rearLampDeck','cabTopper']};
export function scoreFestival(truck,event){
 if(!truck||!event)return null;
 const d=normalizeDecoration(truck.decoration),owned=new Set(ownedParts(truck));
 const active=Object.keys(PARTS).filter(k=>d.accessories[k]&&owned.has(k+':'+d.variants[k]));
 const quality=keys=>keys.reduce((sum,key)=>sum+(active.includes(key)?Math.min(1,d.variants[key]/LEGACY_VARIANT_COUNT(key)):0),0)/keys.length;
 const pieces=Math.round(25*quality(Object.keys(PARTS)));
 const condition=Math.round(10*Math.max(0,Math.min(100,Number(truck.health)||0))/100);
 const panels=[d.left,d.right,d.rear].filter(id=>id!=='none').length;
 const art=panels/3,matching=d.left!=='none'&&d.left===d.right;
 const lights=d.lights?quality(groups.night):0;
 const theme=event.kind==='classic'?Math.round(55*quality(groups.classic))+ (d.lights&&d.palette==='amber'?10:0):
  event.kind==='art'?Math.round(45*art)+(matching?10:0)+(active.includes('cabSign')?10:0):
  Math.round(55*lights)+(d.lights&&['chase','wave'].includes(d.pattern)&&active.includes('sideLights')?10:0);
 return {pieces,condition,theme,total:Math.min(100,pieces+condition+theme),active:active.length};
}
export function medalFor(score){return score>=85?3:score>=65?2:score>=40?1:0;}
const rewardFor=(e,rank)=>Math.floor(e.reward*([0,.25,.55,1][rank]||0));
function awardPart(save,truckId,part){
 const t=save.fleet[truckId];if(!t)return;
 t.partsInventory={version:1,owned:[...new Set([...ownedParts(t),part])]};
}
export function enterFestival(save,eventId,truckId){
 const e=FESTIVALS.find(x=>x.id===eventId),t=Object.hasOwn(save.fleet,truckId)?save.fleet[truckId]:null;
 if(!festivalUnlocked(save,e)||!t)return null;
 const record=festivalState(save.festivals),score=scoreFestival(t,e),rank=medalFor(score.total),previous=record.claimed[e.id]||0;
 record.best[e.id]=Math.max(record.best[e.id]||0,score.total);
 const prize=Math.max(0,rewardFor(e,rank)-rewardFor(e,previous));
 if(rank>previous){record.claimed[e.id]=rank;save.money+=prize;if(rank===3)awardPart(save,truckId,e.part);}
 save.festivals=record;return {score,rank,prize,newTrophy:rank===3&&previous<3};
}
export function cupRound(save){const state=festivalState(save.festivals);return CUP.rounds.find(id=>!state.rounds.includes(id))||null;}
export function cupContract(save,contracts){
 const id=cupRound(save),base=contracts.find(c=>c.id===id&&c.race);
 if(!base||!save.campaign.completed.includes(base.id))return null;
 return {...expandedContract(base),festivalCup:true};
}
export function recordCupWin(save,contract,truckId){
 if(!contract?.festivalCup||!contract.race||!contract.expansion||contract.id!==cupRound(save)||!save.campaign.completed.includes(contract.id)||!Object.hasOwn(save.fleet,truckId))return null;
 const state=festivalState(save.festivals);state.rounds.push(contract.id);
 const won=state.rounds.length===CUP.rounds.length&&!state.cupClaimed;
 if(won){state.cupClaimed=true;save.money+=CUP.reward;awardPart(save,truckId,CUP.part);}
 save.festivals=state;return {rounds:state.rounds.length,won,prize:won?CUP.reward:0};
}
