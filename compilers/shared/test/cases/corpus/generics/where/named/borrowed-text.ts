import { comptime, where } from "lang:comptime";
function nonempty(t: string): boolean { return t !== ""; }
type Tag = string & where<nonempty, _>;
function show(tag: Tag): string { return string(tag); }
export function run(input: string): string { const t = Tag(input); return show(t) + string(t); }
