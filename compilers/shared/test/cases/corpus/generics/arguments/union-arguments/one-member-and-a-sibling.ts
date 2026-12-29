class Ok<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Err<E> { error: E; constructor(error: owned<E>) { this.error = move(error); } }
type Result<T, E> = Ok<T> | Err<E>;
function good<T, E>(r: Result<T, E>, errors: E[]): boolean { return is<Ok<T>>(r); }
export function run(n: int32): boolean { const errors: string[] = []; return good(new Ok<int32>(n), errors); }