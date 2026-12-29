interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
@reference class Cell { all: (() => int32)[]; constructor() { this.all = []; } }
function put(c: mut<Cell>, f: owned<() => int32>): void { c.all.push(move(f)); }
class Events implements Sink { c: Cell; constructor() { this.c = new Cell(); }
  on(this: mut<Events>, f: owned<() => int32>): origins<() => int32, f> { put(this.c, move(f)); return () => 1; } }
export function run(): int32 { let s: Sink = new Events(); return 1; }