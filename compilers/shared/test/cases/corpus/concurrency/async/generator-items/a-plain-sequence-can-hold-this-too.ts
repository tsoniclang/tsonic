interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
export function* rows(): Sequence<Shape> { yield new Square(); }