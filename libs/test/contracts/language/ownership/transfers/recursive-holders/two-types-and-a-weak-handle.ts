import { Arc, Weak } from "common:arc";
import { Mutex } from "common:mutex";
@reference class A {
    b: Arc<Mutex<B | null>>;
    constructor() { this.b = new Arc<Mutex<B | null>>(new Mutex<B | null>(null)); }
}
@reference class B {
    a: Weak<Mutex<A | null>>;
    constructor(a: owned<Weak<Mutex<A | null>>>) { this.a = move(a); }
}
export function run(): int32 {
    const root = new Arc<Mutex<A | null>>(new Mutex<A | null>(new A()));
    const b = new B(root.downgrade());
    return b.a.upgrade() === null ? 0 : 1;
}