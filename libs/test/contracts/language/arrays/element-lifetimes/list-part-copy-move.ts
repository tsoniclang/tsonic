import { replaceAll } from "common:text";
import { record as note, notes } from "./boundary";
class Token { id: int32; constructor(id: int32) { this.id = id; } @drop close(this: mut<Token>): void { note(this.id); } }
export function moved(): uint32 {
    const first = [new Token(1), new Token(2)];
    const fixed: Token[2] = [new Token(3), new Token(4)];
    const all: Token[] = [...move(first), new Token(5), ...move(fixed)];
    note(9);
    return all.len();
}
export function copied(): int32 {
    const rows = [{ n: 1 }, { n: 2 }];
    let all = [...rows.slice(1), ...rows];
    all[0].n = 7;
    return rows[1].n * 100 + all[0].n * 10 + all[2].n;
}
export function bytes(): string {
    const row: uint8[3] = [1, 2, 3];
    const more: uint8[] = [4, 5];
    const all = [...row.slice(1), ...more, 6, ...move(more), ...row];
    let text = "";
    for (const value of all) text += `${value}`;
    return text;
}
export function inserted(at: uint32): uint32 { let list: Token[] = [new Token(1), new Token(2)]; list.insert(at, new Token(3)); note(9); return list.len(); }
export function replaced(text: string, other: string): string { return text.replaceAll("a", other) + text.replaceAll("a", "$&") + text.replaceAll("a", "-"); }
export function events(): int32[] { return notes(); }