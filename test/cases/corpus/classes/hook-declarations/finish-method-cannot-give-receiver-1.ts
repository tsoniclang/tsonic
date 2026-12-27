class Tx { @finish end(this: owned<Tx>): void { sink(move(this)); } }
function sink(t: owned<Tx>): void { move(t).end(); }
export function main(): void {}