interface Add<T extends int32 | float64> { add(x: T, y: T): T; }
class A<T extends int32 | float64 | int8> implements Add<T> { constructor() {} add(x: T, y: T): T { return x + y; } }