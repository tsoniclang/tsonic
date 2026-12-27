class Z { x: int32; constructor() { this.x = 1; } r(this: mut<Z>): void { let k = (): void => { this.x = 2; }; k(); } }
export function main(): void {}