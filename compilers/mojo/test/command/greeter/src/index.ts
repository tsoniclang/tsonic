import { framed } from "./frame";

export function greeting(name: string): string {
    return `Hello ${framed(name)}`;
}
