import { Position, next } from "common:text";
export function run(p: Position): Position | null {
    return p.next();
}
