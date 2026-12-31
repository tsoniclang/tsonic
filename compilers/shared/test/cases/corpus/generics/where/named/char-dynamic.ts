import { where } from "lang:comptime";
function graphic(value: char): boolean { return value.code >= 32; }
type Graphic = char & where<graphic, _>;
export function run(code: uint32): string {
    const value = char(code);
    const named = Graphic(value);
    return `${value} ${named}`;
}
