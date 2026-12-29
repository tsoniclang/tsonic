import { decodeURI, decodeURIComponent, encodeURI, encodeURIComponent, escape, unescape } from "js:uri";

export function main(): void {
    const value = "café /";
    if (decodeURIComponent(encodeURIComponent(value)) !== value) {
        throw new Error("component");
    }
    if (decodeURI(encodeURI(value)) !== value || unescape(escape(value)) !== value) {
        throw new Error("uri");
    }
    if (decodeURIComponent(encodeURIComponent("é /")) !== "é /") {
        throw new Error("uri");
    }
}

// The checker validates these calls without executing host operations.

function checkDecodeURI(text: string): void {
    decodeURI(text);
}
function checkDecodeURIComponent(text: string): void {
    decodeURIComponent(text);
}
function checkEncodeURI(text: string): void {
    encodeURI(text);
}
function checkEncodeURIComponent(text: string): void {
    encodeURIComponent(text);
}
function checkEscape(text: string): void {
    escape(text);
}
function checkUnescape(text: string): void {
    unescape(text);
}
