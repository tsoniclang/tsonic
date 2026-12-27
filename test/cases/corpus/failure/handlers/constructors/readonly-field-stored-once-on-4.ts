function note(): void {}
class Q { readonly x: int32; constructor(q: boolean) { try { note(); } finally { this.x = 2; } } }
export function main(): void {}