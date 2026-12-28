import { IntlPart } from "./values";

export declare class NativeParts implements ImplicitlyCopyable {
    private constructor();
}

declare function nativePartsCount(values: NativeParts): uint32;
declare function nativePartsText(values: NativeParts): string;
declare function nativeType(values: NativeParts, index: uint32): string;
declare function nativeValue(values: NativeParts, index: uint32): string;
declare function nativeUnit(values: NativeParts, index: uint32): string | null;
declare function nativeSource(values: NativeParts, index: uint32): string | null;

export function text(values: NativeParts): string {
    return nativePartsText(values);
}

export function parts(values: NativeParts): IntlPart[] {
    let result: IntlPart[] = [];
    const count = nativePartsCount(values);
    for (let i: uint32 = 0; i < count; i += 1) {
        result.add(new IntlPart(nativeType(values, i), nativeValue(values, i),
            nativeUnit(values, i), nativeSource(values, i)));
    }
    return move(result);
}
