interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
export async function* rows(): AsyncSequence<Shape> { yield new Square(); }