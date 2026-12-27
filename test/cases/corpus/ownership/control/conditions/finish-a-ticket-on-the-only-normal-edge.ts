class Tx { @finish end(this: owned<Tx>): void {} }
function fail(): never { throw new Error("x"); }
export function run(a: boolean): int32 {
    if (a || fail()) {
        const ticket = new Tx();
        move(ticket).end();
        return 1;
    }
}