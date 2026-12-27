function ask(): boolean { return true; }
class Q { readonly x: int32; constructor(q: boolean) { while (ask()) { this.x = 1; } this.x = 2; } }
export function main(): void {}