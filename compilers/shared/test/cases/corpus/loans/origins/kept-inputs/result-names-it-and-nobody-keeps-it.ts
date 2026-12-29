interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
class Events implements Sink { n: int32; constructor() { this.n = 1; } on(this: mut<Events>, f: owned<() => int32>): origins<() => int32, f> { this.n += 1; return move(f); } }
export function run(): int32 { let s: Sink = new Events(); return s.on(() => 7)(); }