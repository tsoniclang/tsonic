function take<T>(items: mut<T[]>): T { return items.remove(0); }
export function run(): string {
    let items: never[] = [];
    try { take<never>(items); }
    catch (e) { return e.message; }
}