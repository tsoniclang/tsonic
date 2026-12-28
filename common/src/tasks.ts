// Registration gives the owning executor one detach function for this waiter.
export declare function suspend(
    register: owned<(resume: owned<(error: owned<Error | null>) => void>) => () => void>
): Task<void>;
