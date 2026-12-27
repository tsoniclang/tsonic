type Id<T> = (x: T) => T;
class Self<F extends typefn<1>> {
    data: F<Self<F>> | null;
    constructor() { this.data = null; }
}
function read(a: Self<Id>): int32 { return a.data === null ? 1 : 2; }
export function run(): int32 { return read(new Self<Id>()); }