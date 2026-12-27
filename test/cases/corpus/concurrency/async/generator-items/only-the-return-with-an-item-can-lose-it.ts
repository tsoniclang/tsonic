class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
async function first<T extends Movable & Sendable>(skip: boolean, items: owned<AsyncSequence<T>>): Task<T | null> {
    if (skip) return null;
    for await (const item of move(items)) return move(item);
    return null;
}
export async function run(skip: boolean, items: owned<AsyncSequence<Ticket>>): Task<void> {
    const t = await first(skip, move(items));
    if (t !== null) move(t).end();
}
