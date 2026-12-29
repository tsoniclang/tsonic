function send<T extends Sync>(t: T): void {}
function g<X extends Send>(h: X): void { send(h); }
export function main(): void {}