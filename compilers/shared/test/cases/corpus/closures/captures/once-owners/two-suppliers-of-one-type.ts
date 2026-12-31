class Log {
    n: int32;
    constructor() {
        this.n = 0;
    }
}
class File {
    log: mut<Log>;
    constructor(log: mut<Log>) {
        this.log = log;
    }
    @drop end(this: mut<File>): void {
        this.log.n += 1;
    }
}
function taken(file: owned<File>, fails: boolean): int32 {
    if (fails) {
        throw new Error("taken");
    }
    return file.log.n + 5;
}
function read(file: File, fails: boolean): int32 {
    if (fails) {
        throw new Error("read");
    }
    return file.log.n + 3;
}
export function run(moves: boolean, call: boolean, fails: boolean): int32 {
    let log = new Log();
    let value: int32 = 0;
    {
        const file = new File(log);
        const job: once<(fails: boolean) => int32> = moves
            ? move((fails: boolean): int32 => taken(move(file), fails))
            : move((fails: boolean): int32 => read(file, fails));
        if (call) {
            try {
                value = move(job)(fails);
            } catch (e) {
                value = 1;
            }
        }
    }
    return value * 10 + log.n;
}
