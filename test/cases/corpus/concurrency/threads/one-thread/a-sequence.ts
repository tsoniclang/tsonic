function send<T extends Sendable>(value: T): void {}
export function run(value: Sequence<int32>): void { send(value); }