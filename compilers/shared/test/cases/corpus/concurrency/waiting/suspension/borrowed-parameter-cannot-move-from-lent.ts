async function pause():Task<int32> { return 2; }
async function read(x:int32[]):Task<int32> { const y=await pause(); return x[0]+y; }export function main(): void {}