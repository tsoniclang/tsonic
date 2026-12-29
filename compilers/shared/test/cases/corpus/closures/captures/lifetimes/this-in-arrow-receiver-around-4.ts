class Z { x: int32; constructor() { this.x = 1; } r(this: owned<Z>): void { const k = (): int32 => this.x; k(); } }
export function main(): void {}