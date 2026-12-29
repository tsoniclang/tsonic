class P implements Copy { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { let p = new P(3); const f = move((): P => p); p.x = 9; return f().x * 10 + p.x; }