import { Pair as P } from "./module.js";
function create(flag: boolean): P<boolean, string> { return new P<boolean, string>(flag, "ok"); }
export function run(flag: boolean): string {
    const p = create(flag);
    return p.left ? p.right : "empty";
}