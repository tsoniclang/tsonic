type Holder = { callback: () => int32 };
function three(): int32 { return 3; }
function call(holder: Holder | null): int32 { return holder === null ? 0 : holder.callback(); }
export function run(some: boolean): int32 { return some ? call({ callback: three }) : call(null); }