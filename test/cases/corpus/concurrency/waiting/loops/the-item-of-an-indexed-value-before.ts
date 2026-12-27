async function pause(): Task<void> {}
class A { n: int32; constructor(n: int32) { this.n = n; } }
class B implements Indexed<A> { items: A[]; constructor() { this.items = [new A(1)]; } count(): uint32 { return this.items.count; } at(position: uint32): borrow<A, this> { return this.items[position]; } }
export async function run(b: owned<B>): Task<int32> { let n: int32 = 0; for (const a of b) { n += a.n; await pause(); } return n; }