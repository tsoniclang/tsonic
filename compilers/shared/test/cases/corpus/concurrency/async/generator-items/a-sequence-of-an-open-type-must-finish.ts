export async function run<T>(items: owned<AsyncSequence<T>>): Task<void> { for await (const item of move(items)) {} }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<AsyncSequence<Ticket>>): Task<void> { return run<Ticket>(move(v)); }
