class A {}
export function run(): int32 { const a = new A(); switch (a) { case 1: return 1; case 5: return 2; default: return 0; } }