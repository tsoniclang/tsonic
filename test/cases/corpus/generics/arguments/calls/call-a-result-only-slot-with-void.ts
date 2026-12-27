interface Service { apply<T>(): void; }
function sink<X>(): void { throw new Error("sink"); }
class Concrete implements Service { apply<U>(): void { sink<U>(); } }
function invoke<A extends Service>(a: A): void { a.apply<void>(); }
export function run(): void { invoke(new Concrete()); }