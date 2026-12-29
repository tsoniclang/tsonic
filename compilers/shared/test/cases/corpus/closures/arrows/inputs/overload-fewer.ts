class Event { n: int32; constructor() { this.n = 1; } }
function on(call: () => void): int32 { call(); return 1; }
function on(call: (event: Event) => void): int32 { call(new Event()); return 2; }
export function run(): int32 { return on(() => { }) * 100 + on(e => { }) * 10 + on((e: Event): void => { }); }