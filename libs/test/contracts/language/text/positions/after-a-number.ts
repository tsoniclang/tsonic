import { after, Position } from "common:text";
export function run(text: string, x: Position): Position | null {
    return text.after(x, 1);
}
