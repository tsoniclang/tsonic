// Owns the URI decode contract cases.
import { decodeURIComponent } from "js:globals";
import { console } from "js:globals";

function show(label: string, text: string): void {
    try {
        const decoded = decodeURIComponent(text);
        console.log(`${label} [${decoded}]`);
    } catch {
        console.log(`${label} error`);
    }
}

export function main(): void {
    show('unreserved', "AZaz09-_.!~*'()");
    show('empty', '');
    show('space', '%20');
    show('slash', '%2F');
    show('percent', '%25');
    show('accented', 'caf%C3%A9');
    show('three bytes', '%E2%82%AC');
    show('four bytes', '%F0%9F%98%83');
    show('lower hex', '%c3%a9');
    show('upper hex', '%C3%A9');
    show('end', '%');
    show('digits', '%G1');
    show('stray', '%80');
    show('short', '%C3');
    show('long', '%C0%AF');
    show('surrogate', '%ED%A0%80');
    show('high', '%F4%90%80%80');
}
