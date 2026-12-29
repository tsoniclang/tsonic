interface Sink { on(this: mut<this>, f: owned<() => int32>): origins<() => int32, f>; }
class Events<T> implements Sink { all: (() => int32)[]; x: T; constructor(x: owned<T>) { this.all = []; this.x = move(x); }
  on(this: mut<Events<T>>, f: owned<() => int32>): origins<() => int32, f> { this.all.push(move(f)); return () => 1; } }
export function run(): int32 { let s: Sink = new Events<int32>(1); return 1; }