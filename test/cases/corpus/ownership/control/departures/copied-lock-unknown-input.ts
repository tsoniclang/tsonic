export function f(m: Shared<Mutex<int32>>, n: Shared<Mutex<int32>>, flag: boolean): void {
    const q = flag ? copy(m) : copy(n);
    using a = m.value.lock();
    using b = q.value.lock();
}