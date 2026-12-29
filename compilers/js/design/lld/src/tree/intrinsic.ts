import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

class Intrinsic implements ImplicitlyCopyable {
    readonly root: string;
    readonly member: string | null;

    constructor(root: string, member: string | null) {
        this.root = root;
        this.member = member;
    }
}

export type { Intrinsic };

export const intrinsicResolve = new Intrinsic("Promise", "resolve");
export const intrinsicImul = new Intrinsic("Math", "imul");
export const intrinsicTrunc = new Intrinsic("Math", "trunc");
export const intrinsicF16round = new Intrinsic("Math", "f16round");
export const intrinsicFround = new Intrinsic("Math", "fround");
export const intrinsicNumber = new Intrinsic("Number", null);
export const intrinsicFromCodePoint = new Intrinsic("String", "fromCodePoint");
export const intrinsicBigInt = new Intrinsic("BigInt", null);
export const intrinsicAsIntN = new Intrinsic("BigInt", "asIntN");
export const intrinsicAsUintN = new Intrinsic("BigInt", "asUintN");
export const intrinsicArray = new Intrinsic("Array", null);
export const intrinsicIsArray = new Intrinsic("Array", "isArray");
export const intrinsicInt8Array = new Intrinsic("Int8Array", null);
export const intrinsicFloat16Array = new Intrinsic("Float16Array", null);
export const intrinsicArrayFrom = new Intrinsic("Array", "from");
export const intrinsicUint8Array = new Intrinsic("Uint8Array", null);
export const intrinsicInt16Array = new Intrinsic("Int16Array", null);
export const intrinsicUint16Array = new Intrinsic("Uint16Array", null);
export const intrinsicInt32Array = new Intrinsic("Int32Array", null);
export const intrinsicUint32Array = new Intrinsic("Uint32Array", null);
export const intrinsicBigInt64Array = new Intrinsic("BigInt64Array", null);
export const intrinsicBigUint64Array = new Intrinsic("BigUint64Array", null);
export const intrinsicAtomicsLoad = new Intrinsic("Atomics", "load");
export const intrinsicAtomicsExchange = new Intrinsic("Atomics", "exchange");
export const intrinsicAtomicsAdd = new Intrinsic("Atomics", "add");
export const intrinsicAtomicsCompareExchange = new Intrinsic("Atomics", "compareExchange");
export const intrinsicAtomicsStore = new Intrinsic("Atomics", "store");
export const intrinsicError = new Intrinsic("Error", null);

export function intrinsicRoot(name: string): boolean {
    design();
}
