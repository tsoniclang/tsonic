function f<F extends typefn<1>, T extends Copy>(x: owned<F<T>>): void {}
export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
class Holder<T> { value: T; state: Ticket; constructor(v: owned<T>, s: owned<Ticket>) { this.value = move(v); this.state = move(s); } }
function request(v: owned<Holder<int32>>): void { f<Holder, int32>(move(v)); }
