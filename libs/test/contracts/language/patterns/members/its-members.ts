import { literal } from "common:pattern";
import { Position, end, find, start } from "common:text";
export function run(t: string): Position { const m = /a/.find(t, t.start()); return m === null ? t.end() : m.text() === "a" ? m.start() : m.end(); }