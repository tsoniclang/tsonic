export function run(): string {
    const handles: Shared<never>[] = [];
    try { return handles[0].value; }
    catch (e) { return e.message; }
}