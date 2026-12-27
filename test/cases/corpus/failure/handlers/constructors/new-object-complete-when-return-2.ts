function note(): void {}
class Q { readonly x: int32; constructor(q: boolean) { try { if (q) return; note(); } finally { note(); } this.x = 1; } }
export function main(): void {}