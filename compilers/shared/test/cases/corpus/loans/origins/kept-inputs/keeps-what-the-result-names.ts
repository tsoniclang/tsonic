interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  on(this: mut<Events>, f: owned<() => int32>): origins<() => int32, f> { if (this.all.len() === 0) { this.all.push(move(f)); return () => 1; } return move(f); } }
export function run(): int32 { let s: Sink = new Events(); return 1; }