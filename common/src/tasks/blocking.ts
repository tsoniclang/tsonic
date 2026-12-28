// The selected provider owns the worker through delivery or retirement.
declare class Join<T extends Sendable> {
    private constructor();
}

declare function spawn<I extends Sendable, T extends Sendable>(
    input: owned<I>, operation: owned<(input: owned<I>) => T>
): Join<T>;

declare function join<T extends Sendable>(worker: owned<Join<T>>): Task<T>;

export async function blocking<I extends Sendable, T extends Sendable>(
    input: owned<I>, operation: owned<(input: owned<I>) => T>
): Task<T> {
    const worker = spawn(move(input), move(operation));
    return await join(move(worker));
}
