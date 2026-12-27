function* numbers(): Sequence<int32> { yield 1; }
class Last { value: int32; constructor() { for (const item of numbers()) this.value = item; } }