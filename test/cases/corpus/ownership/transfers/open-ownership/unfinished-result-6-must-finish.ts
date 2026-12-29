class W<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function f<T>(n: owned<W<T>>): void { }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<W<Ticket>>): void { f<Ticket>(move(v)); }
