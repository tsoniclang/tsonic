class Ok<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Err<E> { error: E; constructor(error: owned<E>) { this.error = move(error); } }
type Result<T, E> = Ok<T> | Err<E>;
function good<T, E>(r: Result<T, E>, values: T[], errors: E[]): boolean { return is<Ok<T>>(r); }
function make(n: int32): Result<int32, string> { if (n > 0) return new Ok<int32>(n); return new Err<string>("no"); }
export function run(n: int32): boolean { const values: int32[] = []; const errors: string[] = []; return good(make(n), values, errors) && good(make(n), [], []); }