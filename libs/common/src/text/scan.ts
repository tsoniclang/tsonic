import { Position } from "./positions";
import { firstMatch } from "./needle";

export function scan(text: string, part: string, from: Position): Position | null {
    return firstMatch(part, from);
}
