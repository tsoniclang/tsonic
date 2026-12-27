import type { Take } from "./modes";
class Token { n: int32; constructor(n: int32) { this.n = n; } }
function read(item: Token): int32 { return item.n; }
function change(item: mut<Token>): void { item.n += 2; }
function consume(item: Take<Token>): int32 { return item.n; }
export function run(): int32 {
    let token = new Token(3);
    const before = read(token);
    change(token);
    return before * 10 + consume(move(token));
}