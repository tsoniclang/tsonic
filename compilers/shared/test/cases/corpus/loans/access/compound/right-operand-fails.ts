function fail():int32{throw new Error("stop");}
export function run():int32{let x:int32=4;try{x+=fail();}catch(e){return x;}return 0;}