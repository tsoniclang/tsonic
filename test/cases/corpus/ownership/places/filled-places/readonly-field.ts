class C { readonly x: int32 | null; constructor() { this.x = null; this.x ??= 4; } }
export function run(): int32 { return 1; }