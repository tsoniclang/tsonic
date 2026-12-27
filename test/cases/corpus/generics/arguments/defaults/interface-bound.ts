interface Ordered { rank(): int32; }
class Bad<T, U extends Ordered = T> { n: int32; constructor() { this.n = 1; } }
class Fine<T extends Ordered, U extends Ordered = T> { n: int32; constructor() { this.n = 1; } }