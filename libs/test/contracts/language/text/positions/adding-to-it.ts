import { Position, start } from "common:text";
export function run(text: string): Position { return text.start() + 1; }