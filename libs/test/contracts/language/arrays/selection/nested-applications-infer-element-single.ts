import { Index } from "common:index";
type Pair<T>=T[2];
type Rows<T,N extends comptime<uint32>>=Pair<T>[N];
function observeRow<T,N extends comptime<uint32>>(rows:Rows<T,N>,position:Index<N>):void{}
function run(rows:(boolean[2])[3],position:Index<3>):void{
    observeRow(rows,position);
    observeRow<boolean,3>(rows,position);
}export function main(): void {}