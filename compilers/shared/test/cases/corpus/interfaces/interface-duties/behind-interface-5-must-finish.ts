function g(): int32 { return 1; }
export function e<T>(t: owned<T>): int32 { g(); return 1; }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket>): int32 { return e<Ticket>(move(v)); }
