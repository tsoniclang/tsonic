type U = { callback: () => int32, y: string } | { x: int32 };
export function run(holder: U): int32 { return holder.callback(); }