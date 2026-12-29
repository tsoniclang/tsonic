import { later } from "./turn";
async function echo(text: owned<string>): Task<string> { await later(); return text + "!"; }
export async function run(): Task<string> { return await echo("long enough for the text to own memory"); }