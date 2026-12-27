function f(): int32 { return 1; }
export function run(): void { let b = 1; [f(), b] = [1, 2]; }