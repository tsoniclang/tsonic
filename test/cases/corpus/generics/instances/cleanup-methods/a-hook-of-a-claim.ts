interface Named { name(): int32; }
class Box<T> implements Named { name(): int32 { return 1; } @drop end(this: mut<Box<T>>): void { throw new Error("x"); } }