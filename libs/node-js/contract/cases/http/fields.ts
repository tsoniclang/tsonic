import { startsWith } from "common:text";
import { stdout } from "node:process";
import { Headers, validateHeaderName } from "node:http";

export function main(): void {
    let headers = new Headers();
    try { validateHeaderName(""); throw new Error("validated empty name"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_HTTP_TOKEN:")) throw move(error); }
    for (const name of ["", ":", "a b"]) {
        try { headers.set(name, "v"); throw new Error("invalid name accepted"); }
        catch (error) { if (!error.message.startsWith("ERR_INVALID_HTTP_TOKEN:")) throw move(error); }
        if (headers.has(name)) throw new Error("invalid name left entry");
    }

    headers.set("X-A", "a\tbé");
    headers.append("X-B", "b1");
    headers.append("x-b", "b2");

    if (!headers.has("x-B")) throw new Error("x-B missing");
    if (headers.has("absent")) throw new Error("absent header present");
    if ((headers.get("x-a") ?? "") !== "a\tbé") throw new Error("header text");
    const values = headers.getValues("x-b");
    if (values.len() !== 2 || values[0] !== "b1" || values[1] !== "b2") throw new Error("order");
    headers.remove("x-b");
    if (headers.has("x-b")) throw new Error("x-b not removed");
    if ((headers.get("x-a") ?? "") !== "a\tbé") throw new Error("lost adjacent field");
    let emptyValues: string[] = [];
    headers.setValues("empty", emptyValues);
    if (!headers.has("empty")) throw new Error("empty header missing");
    if (headers.get("empty") !== null) throw new Error("empty header get");
    let emptyResult = headers.getValues("empty");
    if (emptyResult.len() !== 0) throw new Error("empty header values");

    stdout().write("header-fields ok\n");
}
