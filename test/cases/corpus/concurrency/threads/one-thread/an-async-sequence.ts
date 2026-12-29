function send<T extends Send>(value: T): void {}
export function run(value: AsyncSequence<int32>): void { send(value); }