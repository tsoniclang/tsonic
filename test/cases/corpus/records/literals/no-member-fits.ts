type U = { kind: string, x: int32 } | { kind: string, x: string };
export function run(): void { const u: U = { kind: "a", x: true }; }