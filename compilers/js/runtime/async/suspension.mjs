import { closeWait } from "./library.mjs";

// The package registers synchronously and queues delivery on this owner.
// The promise owns only the stop right. Retire it before calling user code.
export function suspend(register, detach, referenced, install, owner) {
    const { promise, resolve, reject } = Promise.withResolvers();
    let stop = install(register, detach, referenced, deliver, owner);

    function take() {
        const action = stop;
        stop = undefined;
        delete promise[closeWait];
        return action;
    }

    function deliver(error) {
        const action = take();
        if (action === undefined) {
            return;
        }
        try {
            action.release?.(owner);
            if (error === null) {
                resolve();
            } else {
                reject(error);
            }
        } catch (failure) {
            reject(failure);
        }
    }

    promise[closeWait] = () => {
        const action = take();
        if (action !== undefined) {
            try {
                action(owner);
            } finally {
                action.release?.(owner);
            }
        }
    };
    return promise;
}
