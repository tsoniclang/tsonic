import { add } from "common:checked";
const result=sum(4);
function sum(n:int32):int32{if(n===0)return 0;return add(n, sum(n-1));}
export function main():void{}