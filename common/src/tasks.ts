// Register this wait during entry and detach it once on delivery or close.
export declare function suspend(
    register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>
): Task<void>;
