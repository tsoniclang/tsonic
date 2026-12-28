import { Date, console } from "js:globals";

function requireText(name: string, value: string): void {
    if (value === "") throw new Error("empty " + name);
}

export function main(): void {
    const created = new Date(2024, 2, 5, 6, 7, 8);
    requireText("toLocaleDateString()", created.toLocaleDateString());
    requireText("toLocaleDateString(locales)", created.toLocaleDateString("en-US"));
    requireText("toLocaleString()", created.toLocaleString());
    requireText("toLocaleString(locales)", created.toLocaleString("en-US"));
    requireText("toLocaleTimeString()", created.toLocaleTimeString());
    requireText("toLocaleTimeString(locales)", created.toLocaleTimeString("en-US"));

    console.log("date locales ok");
}
