type Holder = { callback: () => int32 };
function three(): int32 { return 3; }
export function run(): int32 { const holder: Holder = { callback: three }; return holder.callback(); }