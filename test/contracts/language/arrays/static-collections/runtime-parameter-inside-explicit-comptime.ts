import { Index } from "common:index";
function run(value:uint32):boolean{return comptime(is<Index<4>>(Index.from<4>(value)));}export function main(): void {}