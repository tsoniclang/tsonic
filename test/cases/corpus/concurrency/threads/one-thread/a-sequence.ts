function send<T extends Send>(value: T): void {}
export function run(value: Sequence<int32>): void { send(value); }