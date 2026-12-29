import { Index } from "common:index";
type Pair<T>=T[2];
type Rows<T,N extends comptime<uint32>>=Pair<T>[N];
function observeRow<T,N extends comptime<uint32>>(rows:Rows<T,N>,position:Index<N>):void{}function run<N extends comptime<uint32>,M extends comptime<uint32>>(rows:Rows<boolean,N>,position:Index<M>):void{observeRow(rows,position);}export function main(): void {}