type Callback=()=>int32;
function put<T>(a:mut<T[]>,v:owned<T>):void{a.push(move(v));}
export function run():int32{const n:int32=7;let a:Callback[]=[];put<Callback>(a,()=>n);return a[0]();}