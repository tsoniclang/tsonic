function choose(change: boolean, replace: boolean): Error {
    try { throw new Error("first"); }
    catch (error) {
        try {
            try {
                if (change) error = new Error("second");
                return move(error);
            } finally { if (replace) throw new Error("last"); }
        } finally { const done = 1; }
    }
}
export function run(change: boolean, replace: boolean): string {
    try { return choose(change, replace).message; }
    catch (error) { return error.message; }
}