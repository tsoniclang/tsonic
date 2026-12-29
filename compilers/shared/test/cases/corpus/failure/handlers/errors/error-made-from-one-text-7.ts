function f(): Error { let s = "a"; const e = new Error(s); s = "b"; return e; }
export function main(): void {}