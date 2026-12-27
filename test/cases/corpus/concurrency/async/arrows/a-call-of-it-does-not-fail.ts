async function pause(): Task<int32> { return 1; }
class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
export async function run(): Task<void> { const f = async (): Task<int32> => { throw new Error("a"); }; const ticket = new Ticket(); const task = f(); move(ticket).end(); await move(task); }