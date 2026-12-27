export function f(m: Shared<Mutex<int32>>, n: Shared<Mutex<int32>>): void {
    const q = copy(n);
    using a = m.value.lock();
    using b = q.value.lock();
}