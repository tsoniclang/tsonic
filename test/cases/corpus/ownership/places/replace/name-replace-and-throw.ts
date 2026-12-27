class Box{n:int32;constructor(n:int32){this.n=n;}}
function fail():int32{throw new Error("value");}
export function run():int32{let x:int32=3;try{replace(x,fail());}catch(e){return x;}return 0;}