function choose(x:int32|null,y:int32|null):int32{return is<int32>(x)&&y!==null?x+y:0;}
export function run(x:int32|null,y:int32|null):int32{return choose(x,y);}