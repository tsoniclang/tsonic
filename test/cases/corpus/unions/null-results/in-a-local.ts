class Count { n: uint32; constructor() { this.n = 0; } }
function note(count: mut<Count>, by: uint32): null { count.n += by; return null; }
function made(count: mut<Count>): string | null { const value: string | null = note(count, 40); return value; }
export function run(): uint32 { let count = new Count(); const value = made(count); return value === null ? count.n : 0; }