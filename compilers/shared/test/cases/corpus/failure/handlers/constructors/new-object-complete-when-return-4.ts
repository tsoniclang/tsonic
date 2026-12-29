function note(): void {}
class Q { readonly x: int32; constructor(q: boolean) { this.x = 1; try { return; } finally { note(); } } }
export function main(): void {}