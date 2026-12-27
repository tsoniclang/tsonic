function take(items: mut<never[]>): never { items.remove(0); }
export function run(): string {
    let items: never[] = [];
    try { take(items); }
    catch (e) { return e.message; }
}