function stop(): void { throw new Error("x"); }
class Box<T> { @drop end(this: mut<Box<T>>): void { stop(); } }