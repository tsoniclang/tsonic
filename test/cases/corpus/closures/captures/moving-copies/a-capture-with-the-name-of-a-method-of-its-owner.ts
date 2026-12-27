import { record, notes } from "./boundary";
class Mark {
    n: int32; constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { record(this.n); }
}
function read(x: Mark): int32 { return x.n; }
function make(release: int32): () => int32 {
    const item = new Mark(4);
    return move((): int32 => read(item) + release);
}
export function run(n: int32): int32[] {
    { const f = make(n); record(f()); record(f()); }
    return notes();
}