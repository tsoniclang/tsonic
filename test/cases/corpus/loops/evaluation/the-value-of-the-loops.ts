class Name { text: string; constructor(text: string) { this.text = text; } }
export function list(): int32 { let all: int32 = 0; const items: int32[] = [1, 2, 3, 9, 4]; for (const item of items) { if (item === 9) break; if (item === 2) continue; all = all * 10 + item; } return all; }
export function array(): int32 { let all: int32 = 0; const items: int32[3] = [1, 2, 3]; for (const item of items) all = all * 10 + item; return all; }
export function nested(): int32 { let all: int32 = 0; const rows: int32[][] = [[1, 2], [], [3]]; for (const row of rows) for (const cell of row) all = all * 10 + cell; return all; }
export function found(text: string): int32 { let at: int32 = 0; const names: Name[] = [new Name("a"), new Name("b")]; for (const name of names) { if (name.text === text) return at; at += 1; } throw new Error("none"); }
export function none(): int32 { let all: int32 = 7; const items: int32[] = []; for (const item of items) all = item; return all; }