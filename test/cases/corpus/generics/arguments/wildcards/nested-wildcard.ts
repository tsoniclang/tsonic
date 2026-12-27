class Pair<A,B>{}
class Other<A,B>{}
type AnyLeft<T>=Pair<T,boolean>;
function label(value:Pair<Pair<int32,string>,boolean>|Pair<Pair<int32|boolean,string>,boolean>|Other<Pair<int32,string>,boolean>):boolean{return is<AnyLeft<Pair<int32,_>>>(value);}
export function first():boolean{return label(new Pair<Pair<int32,string>,boolean>());}
export function second():boolean{return label(new Pair<Pair<int32|boolean,string>,boolean>());}
export function third():boolean{return label(new Other<Pair<int32,string>,boolean>());}