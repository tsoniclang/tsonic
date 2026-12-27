function send<T extends Sendable>(value: T): void {}
export function run(value: Mutex<Task<int32>>): void { send(value); }