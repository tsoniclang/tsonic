function send<T extends Sendable>(t: T): void {}
export function run(items: Map<string, int32>, names: Set<string>): void { send(items); send(names); }