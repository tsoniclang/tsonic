import { domainToASCII, domainToUnicode } from "node:url";

export function main(): void {
    if (domainToUnicode(domainToASCII("example.org")) !== "example.org") throw new Error("domain");
}
