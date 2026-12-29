export function run<F extends typefn<1>, T extends Clone>(value: owned<F<T>>): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
class Holder<T> { value: T; state: Ticket; constructor(v: owned<T>, s: owned<Ticket>) { this.value = move(v); this.state = move(s); } }
function request(v: owned<Holder<int32>>): void { run<Holder, int32>(move(v)); }
