type Use = Swap<string, boolean>;
type Swap<T, U> = Arrow<U, T>;
type Arrow<T, U> = (arg: T) => U;
type Test = Arrow<Use, string>;
function render(flag: boolean): string { return flag ? "yes" : "no"; }
export function run(flag: boolean): string {
    const apply: Test = f => f(flag);
    return apply(render);
}