class Tx { @finish a(this: owned<Tx>): void { move(this).b(); } @finish b(this: owned<Tx>): void {} }
export function main(): void {}