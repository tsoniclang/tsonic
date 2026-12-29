// Releases a value of a type whose values can own each other. A step releases one value and leaves what comes back to such a
// type in `work`, each one as its step and the value. The one on top is next. After an error the others are released too, and
// the last error is thrown.
export function unwind(step, value, executor) {
    const work = [];
    let failed = false,
        last;
    for (;;) {
        try {
            step(value, work, executor);
        } catch (error) {
            failed = true;
            last = error;
        }
        if (work.length === 0) {
            break;
        }
        value = work.pop();
        step = work.pop();
    }
    if (failed) {
        throw last;
    }
}

function stepClosure(value, work, executor) {
    value.step(work, executor);
}

// The function `release` of a closure of such a type.
export function unwindClosure(executor) {
    unwind(stepClosure, this, executor);
}
