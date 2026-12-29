import { atob, btoa } from "js:base64";

export function main(): void {
    if (btoa("abc") !== "YWJj" || atob("YQ==") !== "a") {
        throw new Error("base64");
    }
    if (atob(btoa("ok")) !== "ok") {
        throw new Error("round trip");
    }
}

// The checker validates these calls without executing host operations.

function checkAtob(data: string): void {
    atob(data);
}
function checkBtoa(data: string): void {
    btoa(data);
}
