export function run(change: boolean): string {
    try { throw new Error("first"); }
    catch (error) {
        let text = "";
        try { if (change) error = new Error("second"); }
        finally { text = error.message; }
        return text;
    }
}