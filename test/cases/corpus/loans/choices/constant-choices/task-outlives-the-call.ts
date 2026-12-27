import { later } from "./turn";
const fallback = "this text stays alive after the caller ends";
async function read(text: owned<string>): Task<string> {
    await later();
    return move(text);
}
function start(): Task<string> {
    const name: borrow<string> = fallback;
    return read(name);
}
export async function run(): Task<string> {
    const a = start();
    const b = read(fallback);
    const c = read("literal");
    return await move(a) + ":" + await move(b) + ":" + await move(c);
}