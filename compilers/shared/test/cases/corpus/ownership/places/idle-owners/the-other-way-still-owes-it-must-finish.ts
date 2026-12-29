export function run<T>(row: owned<T | null>): void { if (row === null) return; }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket | null>): void { run<Ticket>(move(v)); }
