interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  on(this: mut<Events>, f: owned<() => int32>): origins<() => int32, f> { this.all.push(move(f)); return () => 1; } }
export function run(): int32 { let s = new Events(); return s.on(() => 7)(); }