function send<T extends Sendable>(t: T): void {}
export function run(items: Map<string, () => void>): void { send(items); }