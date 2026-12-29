function f<T>(x: owned<T>): void {}
export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket>): void { f<Ticket>(move(v)); }
