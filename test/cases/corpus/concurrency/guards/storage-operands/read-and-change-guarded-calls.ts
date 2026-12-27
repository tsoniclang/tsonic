function bump(n: mut<int32>): void { n += 1; }
export function run(): int32 {
    const cell = new Mutex<int32>(2);
    const shared = new Shared<() => int32>((): int32 => 5);
    const callback = new Mutex<() => int32>((): int32 => 7);
    using a = cell.lock();
    using b = callback.lock();
    (a).value = 3;
    bump(a.value);
    return a.value * 100 + shared.value() * 10 + b.value();
}