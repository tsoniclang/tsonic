type Holder = { callback: () => int32 };
function three(): int32 { return 3; }
async function pause(): Task<void> {}
export async function run(): Task<int32> { const holder: Holder = { callback: three }; await pause(); return holder.callback(); }