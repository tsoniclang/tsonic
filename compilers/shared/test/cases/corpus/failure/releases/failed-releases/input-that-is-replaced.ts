class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
function swap(g: owned<() => void>): void { g = () => {}; }
export function run(g: owned<() => void>): void { const t = new Ticket(); swap(move(g)); move(t).end(); }