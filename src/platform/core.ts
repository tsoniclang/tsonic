export type uint32 = number;
export type int32 = number;
export type float64 = number;
export type borrow<Value, _Source = never> = Value;
export type mut<Value> = Value;
export type owned<Value> = Value;
export type origins<Value, _Source> = Value;
export interface ImplicitlyCopyable {}

// The JS representation of an independent owner without a drop action
// transfers its existing storage at last use. Source flow enforces consumption.
export function move<Value>(source: owned<Value>): Value {
    return source;
}

export function isUint32(value: uint32): boolean {
    return Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

export const Error = globalThis.Error;

export function invalidRange(message: string): never {
    throw new RangeError(message);
}
