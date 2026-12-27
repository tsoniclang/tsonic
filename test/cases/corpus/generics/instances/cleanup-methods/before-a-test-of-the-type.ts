class Box<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } @drop end(this: mut<Box<T>>): void { stop(); if (is<string>(this.t)) { return; } } }
function stop(): void { throw new Error("x"); }