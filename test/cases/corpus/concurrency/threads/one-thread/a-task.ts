function send<T extends Send>(value: T): void {}
export function run(value: Task<int32>): void { send(value); }