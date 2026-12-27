function f(): void { new Atomic<uint8>(3); new Shared<uint8 | null>(3); new Mutex<float64>(1); }
export function main(): void {}