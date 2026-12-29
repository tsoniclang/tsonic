export function run<T extends Send>(value: owned<T>): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket>): void { run<Ticket>(move(v)); }
