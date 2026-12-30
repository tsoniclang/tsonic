class Log { n: int32; constructor() { this.n = 0; } }
class Token {
    log: mut<Log>;
    constructor(log: mut<Log>) { this.log = log; }
    @drop end(this: mut<Token>): void { this.log.n += 1; }
}
function use(token: owned<Token>): int32 { return token.log.n + 5; }
function called(): int32 {
    let log = new Log();
    let seen: int32 = 0;
    {
        const token = new Token(log);
        const job: once<() => int32> = move((): int32 => use(move(token)));
        seen = move(job)();
    }
    return seen * 10 + log.n;
}
function kept(): int32 {
    let log = new Log();
    {
        const token = new Token(log);
        const job: once<() => int32> = move((): int32 => use(move(token)));
    }
    return log.n;
}
function chosen(call: boolean): int32 {
    let log = new Log();
    {
        const token = new Token(log);
        const job: once<() => int32> = move((): int32 => use(move(token)));
        if (call) { move(job)(); }
    }
    return log.n;
}
export function run(): int32 { return called() * 1000 + kept() * 100 + chosen(true) * 10 + chosen(false); }