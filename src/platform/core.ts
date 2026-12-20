export type uint32 = number;
export type int32 = number;
export type float64 = number;
export type mut<Value> = Value;
export interface ImplicitlyCopyable {}

export function isUint32(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}
