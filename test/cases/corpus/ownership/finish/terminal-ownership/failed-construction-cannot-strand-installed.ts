
class Tx {
    read(): int32 { return 1; }
    @finish commit(this: owned<Tx>): void {}
    @finish rollback(this: owned<Tx>): void {}
}
function done(t: owned<Tx>, v: int32): void { move(t).commit(); }

        class Container {
            tx: Tx;
            n: int32;
            constructor(d: int32) { this.tx = new Tx(); this.n = 1 / d; }
            @finish close(this: owned<Container>): void { move(this.tx).rollback(); }
        }
    export function main(): void {}