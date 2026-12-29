import { later } from "./turn";
export async function pending(): Task<void> {
    try { await later(); } finally { throw new Error("release failed"); }
}
class Owner {
    @drop end(this: mut<Owner>): void {
        const closing = pending();
    }
}
export function main(): void {
    const owner = new Owner();
}
