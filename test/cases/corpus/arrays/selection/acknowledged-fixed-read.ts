function get(a:int32[4],i:uint32):int32{return unsafe(()=>a[i]);}
export function run(): int32 { const row: int32[4] = [2, 4, 6, 8]; return get(row, 2); }