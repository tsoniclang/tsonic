type Id<T> = T;
function convert(value:Id<float32>):float32{return copy(value);}
export function run(x:int32):int32{const v:float32=float32(x);const y:float32=convert(v);return int32(y);}