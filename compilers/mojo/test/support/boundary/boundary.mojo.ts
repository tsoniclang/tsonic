// Public operations which use the function types of the calling program.
function cors(): (n: int32, next: owned<() => void>) => void {
    return (n: int32, next: owned<() => void>): void => {
        record(n);
        next();
    };
}

function all(calls: owned<(() => void)[]>): void {
    for (const call of calls) {
        call();
    }
}

function nested(): (a: () => void) => (b: owned<() => void>) => void {
    return (a: () => void): ((b: owned<() => void>) => void) => {
        a();
        return (b: owned<() => void>): void => {
            b();
        };
    };
}

function consumer<T>(): ((a: T, call: owned<() => void>) => void) | ((b: int32, call: owned<() => void>) => void) {
    return (n: int32, call: owned<() => void>): void => {
        record(n);
        call();
    };
}

function later(call: owned<() => void>): () => string {
    return move((): string => {
        call();
        return "called";
    });
}

export declare function record(n: int32): void;
export declare function drain(): int32;
