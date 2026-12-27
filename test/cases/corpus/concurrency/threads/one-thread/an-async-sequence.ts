function send<T extends Sendable>(value: T): void {}
export function run(value: AsyncSequence<int32>): void { send(value); }