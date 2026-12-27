type U = { callback: () => int32, y: string } | { x: int32, callback: () => int32 };
function three(): int32 { return 3; }
function go(holder: U): int32 { return holder.callback() * 10 + (holder.callback)(); }
export function run(b: boolean): int32 { return b ? go({ callback: three, y: "a" }) : go({ x: 1, callback: three }); }