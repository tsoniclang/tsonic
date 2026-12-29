export function run<F extends typefn<1>, T extends Clone>(value: owned<F<T>>): void {}
class Holder<T> { value: T; state: int32; constructor(v: owned<T>, s: owned<int32>) { this.value = move(v); this.state = move(s); } }
function request(v: owned<Holder<int32>>): void { run<Holder, int32>(move(v)); }
