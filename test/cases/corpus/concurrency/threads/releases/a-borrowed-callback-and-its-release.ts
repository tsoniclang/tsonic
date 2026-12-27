import { apply, record, drain } from "./boundary";
class Note {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Note>): void { record(1); }
}
class A {
    go(n: int32): int32 {
        const note = new Note(n);
        const f = move((): int32 => note.n);
        return apply(f);
    }
}
function send<T extends Sendable>(a: owned<T>): T { return move(a); }
export function run(n: int32): int32 {
    const a = send(new A());
    const value = a.go(n);
    return value * 10 + drain();
}