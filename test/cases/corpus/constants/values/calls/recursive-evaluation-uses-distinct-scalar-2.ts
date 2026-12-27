const out=f(12);function f(n:int32):int32{if(n===0)return 0;return g(n-1)+1;}function g(n:int32):int32{return f(n);}export function main(): void {}
export function readOut():int32{return out;}