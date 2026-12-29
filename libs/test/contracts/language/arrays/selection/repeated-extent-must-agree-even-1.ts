import { Index } from "common:index";
type Pair<T>=T[2];
type Rows<T,N extends comptime<uint32>>=Pair<T>[N];
function observeRow<T,N extends comptime<uint32>>(rows:Rows<T,N>,position:Index<N>):void{}function run(rows:Rows<boolean,3>,position:Index<2>):void{observeRow(rows,position);}export function main(): void {}