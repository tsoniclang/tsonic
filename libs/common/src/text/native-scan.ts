import { findUnits } from "platform:text";
import { Position } from "./positions";

export { compareScalars } from "platform:text";

export function scan(text: string, part: string, from: Position): Position | null {
    const offset = findUnits(text, part, from.unit());
    return offset === null ? null : Position.fromUnit(text, offset);
}
