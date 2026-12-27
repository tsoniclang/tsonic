class Loop<T = Loop> { n: int32; constructor() { this.n = 1; } }
class More<T, U = More<T[]>> { n: int32; constructor() { this.n = 1; } }