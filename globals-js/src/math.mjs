// Owns the JavaScript natives for Math.
export function nativeAbs(x) { return Math.abs(x); }
export function nativeCeil(x) { return Math.ceil(x); }
export function nativeFloor(x) { return Math.floor(x); }
export function nativeTrunc(x) { return Math.trunc(x); }
export function nativeRound(x) { return Math.round(x); }
export function nativeSign(x) { return Math.sign(x); }
export function nativeSqrt(x) { return Math.sqrt(x); }
export function nativeCbrt(x) { return Math.cbrt(x); }

// Keep the usual two-value call allocation-free. Bound the number of arguments
// in a native call even when the input is a much larger slice.
function aggregate(operation, { data, start, count }) {
    if (count === 2) return operation(data[start], data[start + 1]);
    const end = start + count;
    const block = 4096;
    if (count <= block && start === 0 && end === data.length) return operation(...data);
    let result = operation(...data.slice(start, Math.min(start + block, end)));
    for (let at = start + block; at < end; at += block) {
        result = operation(result, ...data.slice(at, Math.min(at + block, end)));
    }
    return result;
}

export function nativeHypot(values) { return aggregate(Math.hypot, values); }
export function nativeMin(values) { return aggregate(Math.min, values); }
export function nativeMax(values) { return aggregate(Math.max, values); }
export function nativePow(x, y) { return Math.pow(x, y); }
export function nativeExp(x) { return Math.exp(x); }
export function nativeLog(x) { return Math.log(x); }
export function nativeLog2(x) { return Math.log2(x); }
export function nativeLog10(x) { return Math.log10(x); }
export function nativeSin(x) { return Math.sin(x); }
export function nativeCos(x) { return Math.cos(x); }
export function nativeTan(x) { return Math.tan(x); }
export function nativeAsin(x) { return Math.asin(x); }
export function nativeAcos(x) { return Math.acos(x); }
export function nativeAtan(x) { return Math.atan(x); }
export function nativeAtan2(y, x) { return Math.atan2(y, x); }
export function nativeSinh(x) { return Math.sinh(x); }
export function nativeCosh(x) { return Math.cosh(x); }
export function nativeTanh(x) { return Math.tanh(x); }
export function nativeAcosh(x) { return Math.acosh(x); }
export function nativeAsinh(x) { return Math.asinh(x); }
export function nativeAtanh(x) { return Math.atanh(x); }
export function nativeClz32(x) { return Math.clz32(x); }
export function nativeExpm1(x) { return Math.expm1(x); }
export function nativeFround(x) { return Math.fround(x); }
export function nativeImul(x, y) { return Math.imul(x, y); }
export function nativeLog1p(x) { return Math.log1p(x); }
export function nativeRandom() { return Math.random(); }
