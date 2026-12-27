class Box{n:int32;constructor(n:int32){this.n=n;}}
function fail():int32{throw new Error("value");}
export function run():int32{let x:int32[1]=[3];try{replace(x[0],fail());}catch(e){return x[0];}return 0;}