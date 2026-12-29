class Two { a: int32; constructor() { this.a = 1; } @drop close(this: mut<Two>): void {} }
export function run(): int32 { const { a } = new Two(); return a; }