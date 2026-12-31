class Pair { a: string; b: string; constructor(a: string, b: string) { this.a = a; this.b = b; } }
function note(s: string): void { }
class Hook { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } @drop end(this: mut<Hook>): void { note(this.n); } }
class Plain { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
function use(h: Hook): int32 { return 1; }
function plain(h: Plain): int32 { return 1; }
export function run(p: mut<Pair>, c: boolean): int32 { try { if (!c) return 0; throw new Error("x"); } finally { try { const n = use(new Hook(p.b)); throw new Error(n === 1 ? "y" : "z"); } finally { let a: mut<string> = p.a; a = `z`; } } }