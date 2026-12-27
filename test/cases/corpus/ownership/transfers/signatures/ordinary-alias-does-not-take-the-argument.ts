type owned<T> = T;
class Token { n: int32; constructor(n: int32) { this.n = n; } }
function read(token: owned<Token>): int32 { return token.n; }
export function run(): int32 { const t = new Token(5); return read(t) + t.n; }