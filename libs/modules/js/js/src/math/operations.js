export const {
    abs,
    ceil,
    floor,
    trunc,
    round,
    sign,
    sqrt,
    cbrt,
    pow,
    exp,
    log,
    log2,
    log10,
    sin,
    cos,
    tan,
    asin,
    acos,
    atan,
    atan2,
    sinh,
    cosh,
    tanh,
    acosh,
    asinh,
    atanh,
    clz32,
    expm1,
    log1p,
    random,
} = Math;

function aggregate(operation, values) {
    const block = 4096;
    if (values.length <= block) {
        return operation(...values);
    }
    let result = operation(...values.slice(0, block));
    for (let at = block; at < values.length; at += block) {
        result = operation(result, ...values.slice(at, at + block));
    }
    return result;
}

export function min(values) {
    return aggregate(Math.min, values);
}
export function max(values) {
    return aggregate(Math.max, values);
}
export function hypot(values) {
    return aggregate(Math.hypot, values);
}
