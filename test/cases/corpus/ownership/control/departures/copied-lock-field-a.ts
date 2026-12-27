class Pair { a: Mutex<int32>; b: Mutex<int32>; constructor() { this.a = new Mutex<int32>(1); this.b = new Mutex<int32>(2); } }
export function f(m: Shared<Pair>): void {
    const q = copy(m);
    using first = m.value.a.lock();
    using second = q.value.a.lock();
}