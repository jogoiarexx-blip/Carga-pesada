// Itinerários opcionais arcade. Os 30 contratos e rotas clássicas permanecem intactos.
const make=(id,baseId,name,theme,length,seed,curves,profile,landmarks,segments,palette)=>({
 id,baseId,name,theme,length,seed,curves,profile,landmarks,segments,width:14,treeCount:0,
 signs:segments.slice(1).map(([s,label])=>[s+45,label]).concat([[length-250,'CHEGADA ADIANTE']]),...palette
});
export const EXPANSION_ROUTES={
 sb_ipes:make('sb_ipes','ipes','SB-010 · Rodovia dos Ipês','Fazendas e vilas',4600,45010,[[48,.0018],[12,.0041]],[[11,.002],[4,.0038]],
 [['station',440,1,'POSTO FAROL'],['village',1420,-1,'VILA BOA ESPERANÇA'],['silos',2600,1,'FAZENDA DOS IPÊS'],['station',3800,-1,'PARADA DO CAMINHONEIRO']],
 [[0,'ENTRONCAMENTO FAROL'],[1400,'ESTRADA DAS FAZENDAS'],[3000,'VILA DOS IPÊS']],
 {grass:'#819366',leaf:'#506f44',shoulder:'#b6a17e',sky:'#a6bbb0',hill:'#6c8069'}),
 sb_porto:make('sb_porto','porto','SB-020 · Rodovia do Cais','Distrito industrial e porto',4800,45020,[[28,.0017],[9,.0035]],[[7,.0016],[3,.003]],
 [['station',490,1,'POSTO DO CAIS'],['village',1420,-1,'VILA DOS OPERÁRIOS'],['containers',2520,1,'DISTRITO LOGÍSTICO'],['crane',4050,-1,'TERMINAL SALGUEIRO']],
 [[0,'ENTRONCAMENTO FAROL'],[1500,'DISTRITO INDUSTRIAL'],[3250,'PORTO SALGUEIRO']],
 {grass:'#899482',leaf:'#627b62',shoulder:'#a8a498',sky:'#b1c1bf',hill:'#798c81'}),
 sb_vale:make('sb_vale','vale','SB-030 · Serra do Rio Grande','Serra e cerâmica',5100,45030,[[55,.0021],[11,.0047]],[[19,.0019],[4,.0034]],
 [['station',460,1,'POSTO DA SERRA'],['silos',1510,-1,'FAZENDA RIO GRANDE'],['village',2920,1,'VILA DA SERRA'],['station',4080,-1,'PARADA MIRANTE']],
 [[0,'ENTRONCAMENTO FAROL'],[1700,'SUBIDA DA SERRA'],[3500,'VALE DO RIO GRANDE']],
 {grass:'#9a946b',leaf:'#727449',shoulder:'#b79a75',sky:'#c1b9a1',hill:'#9d8666'}),
 sb_duelo:make('sb_duelo','circuito','SB-040 · Desafio das Luzes','Duelos e festival Dekotora',4200,45040,[[42,.0027],[9,.006]],[[8,.002],[3,.004]],
 [['stands',140,-1,'TORCIDA FAROL'],['stands',1020,1,'CURVA DO COIOTE'],['station',2250,-1,'APOIO DAS EQUIPES'],['stands',3670,1,'FESTIVAL DEKOTORA']],
 [[0,'LARGADA · VIA FECHADA'],[1400,'CURVAS DA RIVALIDADE'],[2850,'RETA DO FESTIVAL']],
 {grass:'#617b69',leaf:'#3d6251',shoulder:'#9a947b',sky:'#97b5b2',hill:'#527366'})
};
const BY_BASE=Object.fromEntries(Object.values(EXPANSION_ROUTES).map(r=>[r.baseId,r]));
export function expandedContract(c){
 if(!c||c.expansion||!BY_BASE[c.roadId])return null;
 const r=BY_BASE[c.roadId],length=r.length-120,ratio=length/c.length;
 // A variante é opcional e não altera a economia ou o ranking da pista original.
 return {...c,roadId:r.id,expansion:true,route:r.name,length,time:Math.max(Math.ceil(c.time*ratio),Math.ceil(length/15+40)),pay:Math.round(c.pay*Math.max(1,Math.min(1.8,ratio)))};
}
export function expansionRecordKey(c){return c?.expansion&&Object.hasOwn(EXPANSION_ROUTES,c.roadId)?c.id+':'+c.roadId:null;}
export const SECTOR_LENGTH=240;
export function sectorWindow(s,length){
 const center=Math.floor(Math.max(-SECTOR_LENGTH,Math.min(length+150,Number.isFinite(s)?s:0))/SECTOR_LENGTH);
 const last=Math.ceil((length+150)/SECTOR_LENGTH)-1;
 return Array.from({length:6},(_,i)=>center-1+i).filter(i=>i>=-1&&i<=last);
}
export function sectorExtent(i,length){return [i*SECTOR_LENGTH,Math.min((i+1)*SECTOR_LENGTH,Math.ceil((length+150)/12)*12)];}
export function regionAt(s,route){return route.segments?.findLast(([start])=>s>=start)?.[1]||route.name;}
