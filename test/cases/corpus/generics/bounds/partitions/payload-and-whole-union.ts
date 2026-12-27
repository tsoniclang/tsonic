function increment(x:mut<int32>):void{x+=1;}
function reset(x:mut<int32|null>):void{x=null;}
export function run(start:int32|null,clear:boolean):int32{let x:int32|null=start;if(x!==null){increment((x));if(clear)reset(x);}return x??-1;}