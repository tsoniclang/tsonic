interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  on(this: mut<Events>, f: owned<() => int32>): origins<() => int32, f> { if (this.all.count === 0) { this.all.add(move(f)); return () => 1; } return move(f); } }
export function run(): int32 { let s: Sink = new Events(); return 1; }