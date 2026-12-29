class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
function* plain(): Sequence<Ticket> { yield new Ticket(); }
export async function* rows(): AsyncSequence<Ticket> { for (const t of plain()) yield move(t); }