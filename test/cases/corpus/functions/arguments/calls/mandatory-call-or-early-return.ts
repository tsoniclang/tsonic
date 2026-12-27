function stop(): never { throw new Error("stop"); }
export function run(flag: boolean): boolean {
    if (flag) return true;
    stop();
}