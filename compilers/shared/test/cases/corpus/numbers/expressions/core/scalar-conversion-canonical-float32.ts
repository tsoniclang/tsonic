type Single = float32;
function convert(input: int32): Single { return (float32)(input); }
export function run(x:int32):int32{const y:float32=convert(x);return int32(y);}