class Hook { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } @drop end(this: mut<Hook>): void { note(this.n); } }
function note(s: string): void { }
function use(h: Hook): int32 { return 1; }
export function run(p: mut<string>, c: boolean): int32 { try { if (c) return 0; throw new Error("x"); } finally { try { const h = new Hook(p); use(h); throw new Error("y"); } finally { note("k"); } } }