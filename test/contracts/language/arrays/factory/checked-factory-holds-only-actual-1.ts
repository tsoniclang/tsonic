import { Index } from "common:index";
function touch(first:mut<uint32>,second:Index<2>|null):void{}function run(value:mut<uint32>):void{touch(value,Index.from<2>(0));}export function main(): void {}