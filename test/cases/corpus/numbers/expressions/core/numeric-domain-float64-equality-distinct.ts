function cmp(first:float64,second:float64):boolean{return first===second;}
export function run(x:int32):boolean{const a:float64=float64(x);const b:float64=float64(float32(x));return cmp(a,b);}