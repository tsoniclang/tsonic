interface Sink { on(this: mut<this>, f: owned<() => int32>): int32; }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  on(this: mut<Events>, f: owned<() => int32>): int32 { this.all.push(move(f)); return this.all[0](); } }
export function run(): int32 { let s: Sink = new Events(); return s.on(() => 7); }