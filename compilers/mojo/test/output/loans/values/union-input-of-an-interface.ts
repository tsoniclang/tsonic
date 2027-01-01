// A read union with a loan for each alternative enters a method of an interface, and a function returns a part of it.
class Terminal {
    readonly kind: int32;
    constructor(kind: int32) {
        this.kind = kind;
    }
}
class Decoded {
    readonly kind: Terminal;
    readonly text: string;
    constructor(kind: int32, text: string) {
        this.kind = new Terminal(kind);
        this.text = text;
    }
}
type Token = Terminal | Decoded;
interface Reader {
    kind(token: Token): int32;
}
class Plain implements Reader {
    readonly base: int32;
    constructor(base: int32) {
        this.base = base;
    }
    kind(token: Token): int32 {
        return terminal(token).kind + this.base;
    }
}
function terminal(token: Token): borrow<Terminal, token> {
    return is<Decoded>(token) ? token.kind : token;
}
class Scanner {
    current: Token | null;
    constructor() {
        this.current = new Decoded(4, "x");
    }
    token(): borrow<Token, this> {
        const current: borrow<Token | null> = this.current;
        if (current === null) {
            throw new Error("No current token");
        }
        return current;
    }
    terminal(): borrow<Terminal, this> {
        return terminal(this.token());
    }
}
function ask(reader: Reader, token: Token): int32 {
    return reader.kind(token);
}
export function main(): void {
    const scanner = new Scanner();
    const plain = new Plain(10);
    if (ask(plain, scanner.token()) !== 14 || ask(plain, new Terminal(1)) !== 11 || scanner.terminal().kind !== 4) {
        throw new Error("token");
    }
}
