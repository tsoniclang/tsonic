async function pau(): Task<int32> { return 1; }
async function f<T extends Send>(t: owned<T>): Task<T> { await pau(); return move(t); }
export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket>): Task<Ticket> { return f<Ticket>(move(v)); }
