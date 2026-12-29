class Token { n: int32; constructor(n: int32) { this.n = n; } }
function take(value: owned<Token>): int32 { return value.n; }
function send<T>(read: (v: owned<T>) => int32, item: owned<T>): int32 { return read(move(item)); }
export function run(): int32 { return send<Token>(take, new Token(7)); }