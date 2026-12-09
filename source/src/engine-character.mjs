// Original recorded idle stays the source; small WebAudio layers add differentiated timbre.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const ENGINE_CHARACTERS=Object.freeze({
 aurora:{pitch:1.06,cutoff:1450,turbo:1.05,brake:78},
 estradeiro:{pitch:1.01,cutoff:1250,turbo:1.12,brake:72},
 rochedo:{pitch:.88,cutoff:950,turbo:.92,brake:56},
 peregrino:{pitch:.83,cutoff:820,turbo:.85,brake:49},
 falcao:{pitch:1.10,cutoff:1650,turbo:1.25,brake:68},
 imperador:{pitch:.94,cutoff:1080,turbo:1,brake:61}
});
export const engineCharacter=id=>ENGINE_CHARACTERS[id]||ENGINE_CHARACTERS.aurora;
export function engineMix(id,speed,drive={}){
 const p=engineCharacter(id),v=Math.abs(speed||0),load=clamp((drive.acceleration||0)/3,0,1),brake=clamp(-(drive.acceleration||0)/5,0,1);
 return {rate:clamp((.82+v/75)*p.pitch,.65,1.65),cutoff:p.cutoff+load*720,turboFrequency:(390+v*19)*p.turbo,turbo:load*clamp(v/10,0,1)*.036,brakeFrequency:p.brake+v*2,brake:brake*clamp(v/8,0,1)*.045};
}
export function createEngineLayers(context){
 if(!context?.createOscillator||!context?.createGain)return null;
 const channels=[];
 function stop(){for(const c of channels.splice(0)){try{c.osc.stop();c.osc.disconnect();c.gain.disconnect();}catch{}}}
 function set(param,value){if(param.setTargetAtTime)param.setTargetAtTime(value,context.currentTime,.06);else param.value=value;}
 function update(mix,volume){
  if(!channels.length){try{for(const type of ['sine','triangle']){const osc=context.createOscillator(),gain=context.createGain();osc.type=type;gain.gain.value=0;osc.connect(gain);gain.connect(context.destination);osc.start();channels.push({osc,gain});}}catch{stop();return;}}
  for(const [i,key] of ['turbo','brake'].entries()){const c=channels[i];set(c.osc.frequency,mix[key+'Frequency']);set(c.gain.gain,mix[key]*volume);}
 }
 return {update,stop};
}
