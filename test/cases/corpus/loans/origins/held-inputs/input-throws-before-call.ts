function put(a:mut<int32>,v:int32):void{a=v;}
function fail():int32{throw new Error("stop");}
export function run():int32{let n:int32=4;try{put(n,fail());}catch(e){n=7;return n;}return 0;}