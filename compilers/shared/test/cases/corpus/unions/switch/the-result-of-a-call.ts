function pick(n: int32): int32 | string | null { if (n === 0) return null; if (n === 1) return "a"; return n; }
export function run(): void { switch (pick(1)) { case null: ; default: ; } }