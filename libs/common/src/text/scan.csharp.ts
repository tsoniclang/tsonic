import { findUnit, unitLength } from "platform:text";
import { Position } from "./positions";
import { firstMatch } from "./needle";

export function scan(text: string, part: string, from: Position): Position | null {
    if (unitLength(part) !== 1) {
        return firstMatch(part, from);
    }
    const offset = findUnit(text, part, from.unit());
    return offset === null ? null : Position.fromUnit(text, offset);
}

export { compareScalars } from "platform:text";
