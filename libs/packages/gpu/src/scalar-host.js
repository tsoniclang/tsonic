export function sqrtSingle(x) {
    return Math.fround(Math.sqrt(x));
}
export function sqrtDouble(x) {
    return Math.sqrt(x);
}
export function rsqrtSingle(x) {
    return Math.fround(1 / Math.sqrt(x));
}
export function rsqrtDouble(x) {
    return 1 / Math.sqrt(x);
}
export function expSingle(x) {
    return Math.fround(Math.exp(x));
}
export function expDouble(x) {
    return Math.exp(x);
}
export function exp2Single(x) {
    return Math.fround(2 ** x);
}
export function exp2Double(x) {
    return 2 ** x;
}
export function logSingle(x) {
    return Math.fround(Math.log(x));
}
export function logDouble(x) {
    return Math.log(x);
}
export function log2Single(x) {
    return Math.fround(Math.log2(x));
}
export function log2Double(x) {
    return Math.log2(x);
}
export function log10Single(x) {
    return Math.fround(Math.log10(x));
}
export function log10Double(x) {
    return Math.log10(x);
}
export function sinSingle(x) {
    return Math.fround(Math.sin(x));
}
export function sinDouble(x) {
    return Math.sin(x);
}
export function cosSingle(x) {
    return Math.fround(Math.cos(x));
}
export function cosDouble(x) {
    return Math.cos(x);
}
export function tanhSingle(x) {
    return Math.fround(Math.tanh(x));
}
export function tanhDouble(x) {
    return Math.tanh(x);
}
export function powSingle(x, y) {
    return Math.fround(Math.pow(x, y));
}
export function powDouble(x, y) {
    return Math.pow(x, y);
}
export function fmaSingle(x, y, z) {
    return Math.fround(x * y + z);
}
export function fmaDouble(x, y, z) {
    return x * y + z;
}
export function floorSingle(x) {
    return Math.fround(Math.floor(x));
}
export function floorDouble(x) {
    return Math.floor(x);
}
export function ceilSingle(x) {
    return Math.fround(Math.ceil(x));
}
export function ceilDouble(x) {
    return Math.ceil(x);
}
export function truncSingle(x) {
    return Math.fround(Math.trunc(x));
}
export function truncDouble(x) {
    return Math.trunc(x);
}
