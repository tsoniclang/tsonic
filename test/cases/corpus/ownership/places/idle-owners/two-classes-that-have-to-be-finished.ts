class A { constructor() {} @finish end(this: owned<A>): void {} }
class B { constructor() {} @finish end(this: owned<B>): void {} }
export function run(w: owned<A | B | null>): void { if (is<A>(w)) { move(w).end(); return; } }