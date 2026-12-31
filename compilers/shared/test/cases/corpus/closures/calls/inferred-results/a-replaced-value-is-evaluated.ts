function mark(xs: mut<int32[]>): string { xs.push(7); return "a"; }
export function run(): int32 {
    const f = () => {
        let xs: int32[] = [];
        try {
            try { return mark(xs); }
            finally { throw new Error("discard"); }
        } catch { return xs[0]; }
    };
    return f();
}
