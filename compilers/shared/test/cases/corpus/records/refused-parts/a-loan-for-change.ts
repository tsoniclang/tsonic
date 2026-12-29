class Two { a: int32; constructor() { this.a = 1; } }
export function run(p: mut<Two>): int32 { const { a }: mut<Two> = p; return a; }