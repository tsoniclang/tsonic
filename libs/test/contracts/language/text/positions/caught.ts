import { slice, end } from "common:text";
export function run(a: string, b: string): string {
    try {
        return a.slice(b.end());
    } catch (error) {
        return error.message;
    }
}
