function send<T extends Send>(t: T): void {}
function g<X extends Send>(h: X): void { send(h); }
export function main(): void {}