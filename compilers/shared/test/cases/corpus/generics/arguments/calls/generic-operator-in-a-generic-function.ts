class Point<T>{static [operators.add]<A>(left:Point<A>,right:A):int32{return is<int32>(right)?1:2;}}
function sum<T>(point:Point<T>,amount:T):int32{return point+amount;}
export function run():int32{return sum(new Point<int32>(),1)*10+sum(new Point<boolean>(),true);}