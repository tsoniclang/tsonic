import { notes, record, started } from "./boundary";
function* pending(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}
class Loud {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Loud>): void {
        record(this.id);
        const t = started(pending());
    }
}
class Late<T, X> {
    a: origins<X, a>;
    b: origins<X, b>;
    constructor(a: owned<X>, b: owned<X>, us: mut<T[]>) {
        this.a = move(a);
        us.clear();
        this.b = move(b);
    }
}
function construct<T, X>(a: owned<X>, b: owned<X>, us: mut<T[]>): void {
    const late = new Late<T, X>(move(a), move(b), us);
}
export function run(): int32[] {
    let us: Loud[] = [new Loud(2)];
    try { construct<Loud, Loud>(new Loud(6), new Loud(7), us); }
    catch { if (us.len() === 0) { record(8); } }
    return notes();
}
