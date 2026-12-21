export type uint32 = number;
export type int32 = number;
export type float64 = number;
export type borrow<Value> = Value;
export type mut<Value> = Value;
export type owned<Value> = Value;
export interface ImplicitlyCopyable {}

export function isUint32(value: uint32): boolean {
    return Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

export const Error = globalThis.Error;

export function invalidRange(message: string): never {
    throw new RangeError(message);
}
