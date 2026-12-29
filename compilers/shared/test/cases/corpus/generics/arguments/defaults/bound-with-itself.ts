interface Eq<T> { same(other: T): boolean; }
class One implements Eq<One> { constructor() {} same(other: One): boolean { return true; } }
class Two implements Eq<One> { constructor() {} same(other: One): boolean { return true; } }
class A<T extends Eq<T> = One> { n: int32; constructor() { this.n = 1; } }
class B<T extends Eq<T> = Two> { n: int32; constructor() { this.n = 1; } }