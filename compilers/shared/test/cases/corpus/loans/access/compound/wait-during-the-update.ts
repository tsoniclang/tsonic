import { later } from "./turn";
async function step():Task<int32>{await later();return 5;}
export async function run():Task<int32>{let x:int32=3;x+=await step();return x;}