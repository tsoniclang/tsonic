interface Sink { give(this: mut<this>, to: mut<Box>): void; }
class Box { all: (() => int32)[]; constructor() { this.all = []; } }
class Events implements Sink { all: (() => int32)[]; constructor() { this.all = []; }
  give(this: mut<Events>, to: mut<Box>): void { const f = this.all.pop(); if (f !== null) to.all.push(move(f)); } }
export function run(): int32 { let s: Sink = new Events(); return 1; }