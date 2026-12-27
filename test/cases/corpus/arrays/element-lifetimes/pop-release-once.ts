import { record as note, notes } from "./boundary";
class Token { id: int32; constructor(id: int32) { this.id = id; } @drop close(this: mut<Token>): void { note(this.id); } }
export function last(): int32 {
    let list: Token[] = [new Token(1), new Token(2)];
    const token = list.pop();
    if (token === null) return 0;
    note(8);
    const id = token.id;
    note(9);
    return id;
}
export function dropped(): void { let list: Token[] = [new Token(1), new Token(2)]; list.pop(); note(9); }
export function none(): boolean { let list: Token[] = []; return list.pop() === null; }
export function events(): int32[] { return notes(); }