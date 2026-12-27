class Pair<A,B>{}
function label(value:Pair<int32,string>|Pair<int32,boolean>|Pair<int64,boolean>):int32{if(is<Pair<int32,string>>(value))return 1;if(is<Pair<int32,_>>(value))return 2;return 3;}
export function run():int32{return label(new Pair<int32,string>())*100+label(new Pair<int32,boolean>())*10+label(new Pair<int64,boolean>());}