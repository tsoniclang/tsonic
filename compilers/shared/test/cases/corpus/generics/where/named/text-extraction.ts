import { comptime, where } from "lang:comptime";
function nonempty(text: string): boolean { return text !== ""; }
function allowed(text: string): boolean { return text === "a"; }
type Tag = string & where<nonempty, _>;
type Other = string & where<allowed, _>;
function identify(value: Tag | string | Other): int32 {
    if (is<Tag>(value)) { return 1; }
    if (is<Other>(value)) { return 2; }
    return 3;
}
export function run(value: string): string { const tag = Tag(value); return string(tag); }
