class Count { n: uint32; constructor() { this.n = 0; } }
function note(count: mut<Count>, by: uint32): null { count.n += by; return null; }
function made(count: mut<Count>, absent: boolean): string | null { return absent ? note(count, 40) : "chosen"; }
export function run(): uint32 { let count = new Count(); const value = made(count, true); return value === null ? count.n : 0; }