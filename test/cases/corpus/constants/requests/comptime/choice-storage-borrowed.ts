function read(v:int32|null):int32{return v??3;}
function f(t:boolean):int32{return read(t?1:null);}
export function run():int32{return comptime(f(false))*10+f(true);}