class X { n: int32; constructor() { this.n = 1; } @drop end(this: mut<X>): void { const k = (): void => {}; k(); } }
export function main(): void {}