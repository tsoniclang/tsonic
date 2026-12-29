function code(x:int32):int32{return x+2;}
export function run():int32{const f:(n:int32)=>int32=code;return f(7);}