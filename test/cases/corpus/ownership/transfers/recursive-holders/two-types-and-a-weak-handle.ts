@reference class A {
    b: Shared<Mutex<B | null>>;
    constructor() { this.b = new Shared<Mutex<B | null>>(new Mutex<B | null>(null)); }
}
@reference class B {
    a: Weak<Mutex<A | null>>;
    constructor(a: owned<Weak<Mutex<A | null>>>) { this.a = move(a); }
}
export function run(): int32 {
    const root = new Shared<Mutex<A | null>>(new Mutex<A | null>(new A()));
    const b = new B(root.weak());
    return b.a.upgrade() === null ? 0 : 1;
}