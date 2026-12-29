interface Mapper<T>{apply<V>(item:T,other:V):boolean;}
class Probe<T>implements Mapper<T>{apply<W>(item:T,other:W):boolean{return is<W>(item);}}
function invoke<X extends Mapper<T>,T>(mapper:X,item:T):boolean{return mapper.apply(item,int32(1));}
export function truth():boolean{return invoke(new Probe<boolean>(),true);}
export function number():boolean{return invoke(new Probe<int32>(),int32(4));}