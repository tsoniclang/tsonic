import { Counts, framed } from "./frame";

export function greeting(name: string): string {
    let counts = new Counts();
    return `Hello ${framed(counts, name)}`;
}
