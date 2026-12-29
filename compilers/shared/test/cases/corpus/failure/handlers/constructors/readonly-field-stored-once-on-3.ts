function one(): int32 { return 1; }
class Q { readonly x: int32; constructor(q: boolean) { try { this.x = one(); one(); } catch (e) { this.x = 2; } } }
export function main(): void {}