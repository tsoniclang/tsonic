import { Convert, type ClrArray } from "System";
import { Encoding } from "System.Text";

// Decode bytes directly. A leading BOM is data in a node file.
export function decode(bytes: ClrArray<uint8>, encoding: string): string {
    if (encoding === "utf8") return Encoding.UTF8().GetString(bytes);
    if (encoding === "latin1") return Encoding.Latin1().GetString(bytes);
    if (encoding === "ascii") {
        for (let i: int32 = 0; i < bytes.length(); i += 1) bytes.set(i, bytes.get(i) & 127);
        return Encoding.ASCII().GetString(bytes);
    }
    if (encoding === "utf16le") {
        const size = bytes.length();
        return Encoding.Unicode().GetString(bytes, 0, size - size % 2);
    }
    if (encoding === "hex") return Convert.ToHexStringLower(bytes);
    if (encoding === "base64") return Convert.ToBase64String(bytes);
    if (encoding === "base64url") {
        const text = Convert.ToBase64String(bytes);
        return text.split("=")[0].split("+").join("-").split("/").join("_");
    }
    throw new Error("Unrecognized file encoding");
}
