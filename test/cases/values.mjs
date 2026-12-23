// Arguments and results of calls: JSON values as a case writes them, and the values of a JavaScript module.
export function argument(value) {
    if (Array.isArray(value)) return value.map(argument);
    if (typeof value !== "object" || value === null) return value;
    return value.integer === undefined ? Number(value.float) : BigInt(value.integer);
}

function result(value) {
    if (Array.isArray(value)) return value.map(result);
    if (typeof value === "bigint") return { integer: String(value) };
    if (Object.is(value, -0)) return { float: "-0" };
    if (typeof value === "number" && !Number.isFinite(value)) return { float: String(value) };
    return value;
}

export function called(run, inputs) {
    try {
        const value = run(...inputs.map(argument));
        return value === undefined ? {} : { gives: result(value) };
    } catch (error) {
        return { throws: error instanceof Error ? error.message : String(error) };
    }
}
