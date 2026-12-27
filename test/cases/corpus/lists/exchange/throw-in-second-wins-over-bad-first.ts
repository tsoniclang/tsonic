function fail():uint32{throw new Error("second");}
export function run():string{let a:int32[]=[4];try{a.exchange(2,fail());}catch(e){return e.message;}return "no";}