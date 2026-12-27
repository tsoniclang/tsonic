function stop(): boolean { throw new Error("unexpected"); }
export function run(): boolean {
    let x = false;
    x &&= stop();
    x ||= true;
    x ||= stop();
    return x;
}