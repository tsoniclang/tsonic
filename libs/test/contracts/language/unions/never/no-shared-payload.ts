import { Arc } from "common:arc";
export function run(): string {
    const handles: Arc<never>[] = [];
    try { return handles[0].value; }
    catch (e) { return e.message; }
}