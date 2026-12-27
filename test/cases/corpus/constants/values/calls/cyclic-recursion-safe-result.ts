function f(n:int32):int32{if(n===0)return 7;return f(n-1);}
export function run():int32{return f(2);}