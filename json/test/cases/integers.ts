import { Copyable } from "lang:capabilities";
import { parse, stringify } from "@tsonic/json";

function reject<T extends Copyable>(name: string, text: string): void {
    try { parse<T>(text); }
    catch (error) {
        if (error.message === "$ — expected " + name + " at UTF-16 offset 0") return;
        throw move(error);
    }
    throw new Error(name + " accepted " + text);
}

function limits<T extends Copyable>(name: string, signed: boolean, max: string, overflow: string): void {
    if (stringify<T>(parse<T>("-0")) !== "0") throw new Error(name + " negative zero");
    if (signed) {
        if (stringify<T>(parse<T>("-1")) !== "-1") throw new Error(name + " negative one");
    } else reject<T>(name, "-1");
    if (stringify<T>(parse<T>(max)) !== max) throw new Error(name + " maximum");
    reject<T>(name, overflow);
    reject<T>(name, "1.0");
    reject<T>(name, "1e0");
}

export function main(): void {
    limits<int8>("int8", true, "127", "128");
    limits<uint8>("uint8", false, "255", "256");
    limits<int16>("int16", true, "32767", "32768");
    limits<uint16>("uint16", false, "65535", "65536");
    limits<int32>("int32", true, "2147483647", "2147483648");
    limits<uint32>("uint32", false, "4294967295", "4294967296");
    limits<int64>("int64", true, "9223372036854775807", "9223372036854775808");
    limits<uint64>("uint64", false, "18446744073709551615", "18446744073709551616");
}
