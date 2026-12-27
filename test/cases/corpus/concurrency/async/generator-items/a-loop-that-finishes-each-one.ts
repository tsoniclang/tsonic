class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
function* plain(): Sequence<Ticket> { yield new Ticket(); }
export async function* rows(): AsyncSequence<int32> { for (const t of plain()) { move(t).end(); yield 1; } }