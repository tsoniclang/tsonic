function advance(value:mut<int32>):void{value+=1;}
type Update<T>=(value:mut<T>)=>void;
class Visit<T>{constructor(run:Update<T>,value:mut<T>){run(value);}}
export function run():int32{let x:int32=1;new Visit<int32>(advance,x);return x;}