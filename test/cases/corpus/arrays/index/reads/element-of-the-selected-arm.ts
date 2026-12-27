function first(a:int32[1]|boolean[1]):int32{if(is<int32[1]>(a))return a[0];return a[0]?-1:-2;}
export function number():int32{return first([7]);}
export function truth(flag:boolean):int32{return first([flag]);}