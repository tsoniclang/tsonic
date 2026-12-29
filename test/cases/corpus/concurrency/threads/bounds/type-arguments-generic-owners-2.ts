function send<T extends Send>(t: T): void {}
function g(h: () => void): void { send(h); }
export function main(): void {}