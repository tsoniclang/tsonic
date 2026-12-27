function work(): string {
    try { throw new Error("failure"); }
    catch (e) { return e.message; }
}
const answer: string = work();
export function run(): string { return answer; }
export function direct(): string { return work(); }