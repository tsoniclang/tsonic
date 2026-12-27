class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
function* rows(): Sequence<Ticket> { yield new Ticket(); }
export function run(): void { for (const t of rows()) move(t).end(); }