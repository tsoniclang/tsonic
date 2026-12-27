export function listRest(): int32 {
    let a: { xs: int32[] } = { xs: [] };
    [...a.xs] = [1, 2, 3];
    return a.xs[0];
}
export function recordRest(): int32 {
    let a = { n: 0, rest: { b: 0 } };
    ({ a: a.n, ...a.rest } = { a: 2, b: 3 });
    return a.n * 10 + a.rest.b;
}