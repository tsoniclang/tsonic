export const events = [];
export const failure = new Error("observation failed");

function record(...event) {
    events.push(event);
    console.log(JSON.stringify(event));
}

export function observe(red, first, second, count) {
    record("observe", red, first, second, count);
    if (process.env.FAIL_OBSERVATION === "1") {
        throw failure;
    }
}

export function closed() {
    record("closed");
}
