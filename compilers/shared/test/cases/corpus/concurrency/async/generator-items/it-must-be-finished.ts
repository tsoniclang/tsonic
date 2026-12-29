class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
export async function* rows(): AsyncSequence<Ticket> { yield new Ticket(); }