const out=deep(5000);function deep(n:int32):int32{return n===0?1:deep(n-1)+1;}export function main(): void {}
export function readOut():int32{return out;}