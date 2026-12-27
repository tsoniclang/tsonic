class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
function* plain(): Sequence<Ticket> { yield new Ticket(); }
export async function* rows(): AsyncSequence<Ticket> { const other = new Ticket(); yield* plain(); move(other).end(); }