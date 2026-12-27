const out=step<int32>(3000);function step<T>(n:int32):int32{return n===0?7:step<T>(n-1);}export function main(): void {}
export function readOut():int32{return out;}