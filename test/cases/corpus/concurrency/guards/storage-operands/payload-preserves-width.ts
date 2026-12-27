export function run(): boolean {
    const small = new Atomic<uint8>(3);
    const maybe = new Shared<uint8 | null>(4);
    const number = new Mutex<float64>(1);
    using g = number.lock();
    return small.load() === 3 && maybe.value !== null && maybe.value === 4 && g.value === 1.0;
}