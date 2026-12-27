function on(call: (a: int32) => void): int32 { call(1); return 1; }
function on(call: (a: int32, b: int32) => void): int32 { call(1, 2); return 2; }
export function run(): int32 { return on(x => { }) * 100 + on((x, y) => { }) * 10 + on(() => { }); }