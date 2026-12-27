
class Tx {
    read(): int32 { return 1; }
    @finish commit(this: owned<Tx>): void {}
    @finish rollback(this: owned<Tx>): void {}
}
function done(t: owned<Tx>, v: int32): void { move(t).commit(); }
function run(d: int32): void {const tx = new Tx(); move(tx).commit(); move(tx).rollback();}export function main(): void {}