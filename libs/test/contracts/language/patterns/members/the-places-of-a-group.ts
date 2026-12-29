import { literal } from "common:pattern";
import { Position, find } from "common:text";
export function run(t: string): Position | null { const m = /(?<y>a)/.find(t); return m === null ? null : (m.groupStart("y") ?? m.groupEnd(1)); }