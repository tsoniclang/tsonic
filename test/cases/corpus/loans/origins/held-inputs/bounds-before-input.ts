function put(a:mut<int32>,v:int32):void{a=v;}
function index(n:mut<int32>):uint32{n=n*10+1;return 0;}
function right(n:mut<int32>):int32{n=n*10+2;return 5;}
export function run():int32{let a:int32[]=[];let n:int32=0;try{put(a[index(n)],right(n));}catch(e){return n;}return 0;}