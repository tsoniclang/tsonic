import { encodeURIComponent, decodeURIComponent, encodeURI, decodeURI, escape, unescape } from "js:uri";

export function main(): void {
    const value = "café /";
    if (decodeURIComponent(encodeURIComponent(value)) !== value) throw new Error("component");
    if (decodeURI(encodeURI(value)) !== value || unescape(escape(value)) !== value) throw new Error("uri");
    if (decodeURIComponent(encodeURIComponent("é /")) !== "é /") throw new Error("uri");
}
