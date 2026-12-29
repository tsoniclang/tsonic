import { startsWith } from "common:text";
import { atob, btoa } from "js:base64";
import { console } from "js:console";

export function main(): void {
    if (btoa("") !== "" || atob(" \n") !== "") throw new Error("empty");
    if (atob(" /w=\t= ") !== "ÿ" || btoa("ÿ") !== "/w==") throw new Error("byte limit");
    let invalid = false;
    try { btoa("Ā"); }
    catch (error) { invalid = error.message.startsWith("ERR_INVALID_CHARACTER:"); }
    if (!invalid) throw new Error("outside Latin-1");
    invalid = false;
    try { atob("AA="); }
    catch (error) { invalid = error.message.startsWith("ERR_INVALID_CHARACTER:"); }
    if (!invalid || atob("/w") !== "ÿ") throw new Error("padding");
    console.log("base64 ok");
}
