class C { x: int32 | null; constructor() { this.x = null; this.x ??= 4; } }
export function run(): int32 { return new C().x ?? 0; }