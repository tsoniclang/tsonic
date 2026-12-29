function f<F extends typefn<1>, T extends Copy>(x: owned<F<T>>): void {}
export function main(): void {}
class Holder<T> { value: T; state: int32; constructor(v: owned<T>, s: owned<int32>) { this.value = move(v); this.state = move(s); } }
function request(v: owned<Holder<int32>>): void { f<Holder, int32>(move(v)); }
