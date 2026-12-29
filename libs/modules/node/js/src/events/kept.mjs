import { nextTick } from "node:process";

export function reportError(error) {
    nextTick(() => {
        throw error;
    });
}

// A source may detach during a call, including through nested dispatch.
export function keep(callback, report = reportError) {
    let active = 0;

    function finish() {
        if (!call.ended || active || callback === null) {
            return;
        }
        const owned = callback;
        callback = null;
        try {
            owned.release?.();
        } catch (error) {
            report(error);
        }
    }

    function returned() {
        active--;
        finish();
    }

    function call(...args) {
        if (call.ended) {
            return;
        }
        active++;
        let pending = false;
        try {
            const result = callback.apply(this, args);
            if (!(result instanceof Promise)) {
                return result;
            }
            const watched = result.finally(returned);
            pending = true;
            return watched;
        } finally {
            if (!pending) {
                returned();
            }
        }
    }

    call.ended = false;
    call.end = () => {
        call.ended = true;
        finish();
    };
    return call;
}
