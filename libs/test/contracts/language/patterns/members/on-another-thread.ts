import { RegExp, literal } from "common:pattern";
async function find(t: owned<string>, r: owned<RegExp>): Task<boolean> { return r.test(t); }
export async function run(t: owned<string>): Task<boolean> { return await find(t, /a/); }