import { Sendable } from "lang:capabilities";

// The writer joins the worker inside the task and retires a late result exactly once.
declare function spawn<I extends Sendable, T extends Sendable>(
    input: owned<I>, operation: owned<(input: owned<I>) => T>
): Task<T>;

export async function blocking<I extends Sendable, T extends Sendable>(
    input: owned<I>, operation: owned<(input: owned<I>) => T>
): Task<T> {
    return await spawn(move(input), move(operation));
}
