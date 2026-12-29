class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(): Task<void> { const ticket = new Ticket(); for await (const n of rows()) {} move(ticket).end(); }