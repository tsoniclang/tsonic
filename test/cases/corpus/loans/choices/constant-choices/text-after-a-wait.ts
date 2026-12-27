import { later } from "./turn";
const fallback = "text";
export async function run(): Task<string> {
    const a: borrow<string> = fallback;
    await later();
    return a + ":" + fallback;
}