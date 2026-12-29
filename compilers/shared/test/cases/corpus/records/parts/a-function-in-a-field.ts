function make(): { run: (x: int32) => int32 } { return { run: x => x + 1 }; }
export function run(): int32 { const { run: go } = make(); return go(2); }