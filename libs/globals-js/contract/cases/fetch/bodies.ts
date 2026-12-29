import { clone as cloneHandle } from "lang:ownership";
import { console } from "js:console";
import { Response, RequestInit, Request, FormData } from "js:fetch";

export async function main(): Task<void> {
    let form = new FormData();
    form.append("a", "one");
    const input: uint8[] = [92, 0, 255];
    form.append("file", input, "one.bin");
    let response = new Response(form);
    const decoded = await response.formData();
    const bytes = decoded.getBytes("file");
    if (bytes === null || bytes.len() !== 3 || bytes[2] !== 255) throw new Error("file");
    console.log(decoded.get("a") ?? "missing");
    let init = new RequestInit();
    init.method = "POST";
    init.body = "text";
    let request = new Request("https://example.invalid", init);
    let clone = request.clone();
    let alias = request.cloneHandle();
    console.log(await alias.text());
    if (!request.bodyUsed()) throw new Error("request body slot not shared");
    console.log(await clone.text());
}
