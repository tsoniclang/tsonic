function accept(value:owned<int32>):int32{return value;}
function choose(input:int32|null,fallback:int32):int32{return accept(input??fallback);}
export function run(input:int32,fallback:int32,useInput:boolean):int32{const maybe:int32|null=useInput?input:null;return choose(maybe,fallback);}