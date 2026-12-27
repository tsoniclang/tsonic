type U = { callback: () => int32, y: string } | { callback: (n: int32) => int32 };
export function run(holder: U): int32 { return holder.callback(); }