type Optional<T> = T | null;
type Reverse<T> = null | T;
type Ignore<T> = string;
type A = Optional<Optional<string>>;
type B = Reverse<string>;
type C = Ignore<boolean>;
type D = Ignore<null>;
function shared(x: C): D { return x.clone(); }
function join(a: A, b: B): string { return (a ?? "-") + (b ?? "!"); }
export function run(flag: boolean): string {
    if (flag) return join(shared("a"), null);
    return join(null, shared("b"));
}