function send<T extends Sendable>(value: T): void {}
export function run(value: Task<int32>): void { send(value); }