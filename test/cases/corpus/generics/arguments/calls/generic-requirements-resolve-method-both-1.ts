interface Mapper<T>{apply<V>(item:T,other:V):boolean;}
class Probe<T> implements Mapper<T>{apply<W>(item:T,other:W):boolean{return is<W>(item);}}
function invoke<X extends Mapper<T>,T>(mapper:X,item:T):boolean{return mapper.apply(item,1);}
function run(mapper:Probe<boolean>):void{invoke(mapper,true);}export function main(): void {}