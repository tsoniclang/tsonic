
class Tx {
    read(): int32 { return 1; }
    @finish commit(this: owned<Tx>): void {}
    @finish rollback(this: owned<Tx>): void {}
}
function done(t: owned<Tx>, v: int32): void { move(t).commit(); }

        class Group {
            tx: Tx;
            constructor() { this.tx = new Tx(); }
            @finish close(this: owned<Group>): void { const n = 1 / 0; move(this.tx).commit(); }
        }
    export function main(): void {}