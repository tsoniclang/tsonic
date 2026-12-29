type U = { callback: () => int32, y: string } | { x: int32, callback: () => int32 } | string;
function three(): int32 { return 3; }
function go(holder: U): int32 { if (has<{ callback: () => int32 }>(holder)) return holder.callback(); return 0; }
export function run(): int32 { return go({ x: 1, callback: three }) * 10 + go("a"); }