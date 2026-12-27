function observe(t: Task<int32>): void {}
export function run(x: mut<Task<int32>>, y: owned<Task<int32>>): void {
    try { x = move(y); } catch (err) { observe(x); }
}