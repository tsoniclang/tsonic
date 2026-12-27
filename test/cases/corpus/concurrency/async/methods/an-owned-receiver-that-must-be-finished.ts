async function pause(): Task<void> {}
class A { constructor() {} @finish end(this: owned<A>): void {} async f(this: owned<A>): Task<void> { await pause(); move(this).end(); } }
export function run(): void {}