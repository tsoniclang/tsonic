type Callback=()=>int32;
function put<T>(a:mut<T[]>,v:owned<T>):void{a.add(move(v));}
export function run():int32{let a:Callback[]=[];put<Callback>(a,()=>7);return a[0]();}