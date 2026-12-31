class Log {
    n: int32;
    calls: int32;
    constructor() {
        this.n = 0;
        this.calls = 0;
    }
}
class Token {
    log: mut<Log>;
    constructor(log: mut<Log>) {
        this.log = log;
    }
    @drop end(this: mut<Token>): void {
        this.log.n += 1;
    }
}
function consume(token: owned<Token>, n: int32): int32 {
    return token.log.n + n + 5;
}
function argument(mode: int32): int32 {
    if (mode === 0) {
        throw new Error("argument");
    }
    return mode;
}
function probe(mode: int32): int32 {
    let log = new Log();
    let value: int32 = 0;
    {
        let token = new Token(log);
        const job: once<(n: int32) => int32> = move((n: int32): int32 => {
            token.log.calls += 1;
            if (n === 1) {
                throw new Error("closure");
            }
            return consume(move(token), n);
        });
        try {
            value = move(job)(argument(mode));
        } catch (e) {
            value = 0;
        }
    }
    return value * 100 + log.n * 10 + log.calls;
}
export function run(): int32 {
    return probe(0) * 1000 + probe(1) * 100 + probe(2);
}
