interface Sink { take(this: mut<this>, from: mut<Box>): void; }
class Box { all: (() => int32)[]; constructor() { this.all = []; } }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  take(this: mut<Events>, from: mut<Box>): void { const f = from.all.pop(); if (f !== null) this.all.push(move(f)); } }
export function run(): int32 { let s: Sink = new Events(); return 1; }