import { FormatOptions, inspect, styleText, TextEncoder } from "node:util";
import { stdout } from "node:process";

export function main(): void {
    const styles: string[] = ["invalid", "green", "bold", "invalid"];
    const styled = styleText(styles.slice(1, 3), "A");
    if (styled !== "\u001b[32m\u001b[1mA\u001b[22m\u001b[39m") throw new Error("style order");
    if (styleText("grey", "A") !== styleText("gray", "A")) throw new Error("alias");
    try { const invalid = styleText("invalid", "A"); }
    catch (error) {
        if (error.message.startsWith("ERR_INVALID_ARG_VALUE")) stdout().write("style\n");
    }
    const numbers: float64[] = [99.0, 1.0, 2.0, 99.0];
    stdout().write(inspect(numbers.slice(1, 3)) + "\n");
    let data: uint8[] = [77, 0, 0, 88];
    const encoder = new TextEncoder();
    const used = encoder.encodeInto("A€", data.slice(1, 3));
    if (used.read !== 1 || used.written !== 1 || data[0] !== 77 || data[1] !== 65 || data[2] !== 0 || data[3] !== 88) throw new Error("offset");
    let options = new FormatOptions();
    options.showHidden = true;
    const printed = inspect(data.slice(1, 3), options);
    if (!printed.contains("[byteLength]: 2") || printed.contains("[byteLength]: 4")) throw new Error("hidden length");
    stdout().write(inspect(data.slice(1, 3)) + "\n");
}
