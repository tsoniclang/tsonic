import {
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt8,
} from "@names/declarations/standard";
import { Error, is } from "@platform/core";
import { formBoolean, NumberShape, PlainShape, type Shape } from "../../layout/model/shape.js";
import {
    type Intrinsic,
    intrinsicBigInt64Array,
    intrinsicBigUint64Array,
    intrinsicInt16Array,
    intrinsicInt32Array,
    intrinsicInt8Array,
    intrinsicUint16Array,
    intrinsicUint32Array,
    intrinsicUint8Array,
} from "../../tree/intrinsic.js";

// A Word holds an integer or a boolean. Another width could truncate a store.
export function atomicArray(shape: Shape): Intrinsic {
    if (is<PlainShape>(shape) && shape.form.same(formBoolean)) {
        return intrinsicUint8Array;
    }
    if (is<NumberShape>(shape)) {
        const domain = shape.domain;
        if (domain.same(domainInt8)) {
            return intrinsicInt8Array;
        }
        if (domain.same(domainInt16)) {
            return intrinsicInt16Array;
        }
        if (domain.same(domainInt32)) {
            return intrinsicInt32Array;
        }
        if (domain.same(domainInt64)) {
            return intrinsicBigInt64Array;
        }
        if (domain.same(domainUInt8)) {
            return intrinsicUint8Array;
        }
        if (domain.same(domainUInt16)) {
            return intrinsicUint16Array;
        }
        if (domain.same(domainUInt32)) {
            return intrinsicUint32Array;
        }
        if (domain.same(domainUInt64)) {
            return intrinsicBigUint64Array;
        }
    }
    throw new Error("Expected an integer or boolean Word payload");
}
