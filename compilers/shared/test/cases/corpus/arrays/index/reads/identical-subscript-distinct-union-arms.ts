function alter(a:mut<int32[1]|boolean[1]>):void{
if(is<int32[1]>(a)){const n:int32=a[0];}else{const s:boolean=a[0];}}export function main(): void {}