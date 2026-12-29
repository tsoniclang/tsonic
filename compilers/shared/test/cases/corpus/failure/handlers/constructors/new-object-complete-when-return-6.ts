class Q { readonly x: int32; constructor(q: boolean) { try { if (q) return; throw new Error("a"); } finally { this.x = 1; } } }
export function main(): void {}