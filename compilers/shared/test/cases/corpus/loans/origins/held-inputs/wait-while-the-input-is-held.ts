import { later } from "./turn";
function put(a:mut<int32>,v:int32):void{a=v;}
async function step():Task<int32>{await later();return 5;}
export async function run():Task<int32>{let x:int32=3;put(x,await step());return x;}