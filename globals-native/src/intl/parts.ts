import {
    nativePartsCount, nativePartsText, nativeType, nativeValue, nativeUnit, nativeSource, NativeParts
} from "platform:intl/parts";
import { IntlPart } from "./values";

export { NativeParts } from "platform:intl/parts";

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
