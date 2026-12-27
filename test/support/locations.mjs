export const program = `import { pause } from "./Events";
class Cell {
    n: mut<int32>;
    constructor(n: mut<int32>) { this.n = n; }
    add(this: mut<Cell>): void { this.n += 1; }
}
export function plain(n:mut<int32>): void { pause(); n += 1; }
export function closure(n:mut<int32>): void {
    let add = ():void => { n += 1; };
    pause();
    add();
}
export function field(n:mut<int32>): void { let cell = new Cell(n); pause(); cell.add(); }
export function cleanup(n:mut<int32>): void {
    let add = ():void => { n += 1; };
    try { throw new Error("mark"); } finally { pause(); add(); }
}
export function read(n:int32): int32 {
    const get = ():int32 => n;
    pause();
    return get();
}`;

export const provider = `namespace locations {
    public static class Events {
        public static System.Action During = () => {};
        public static void pause() => During();
    }
}`;

export const client = `class Probe {
    sealed class Cell { public int left = 11, n = 100, right = 22; }
    delegate void Update(ref int n);
    static readonly object?[] garbage = new object?[1024];
    static int calls;
    static void Compact() {
        ++calls;
        Array.Clear(garbage);
        GC.Collect(2, GCCollectionMode.Forced, true, true);
    }
    static void Check(Update update, bool fails, bool array) {
        for (int i = 0; i < garbage.Length; ++i) garbage[i] = new byte[1024];
        var cell = new Cell();
        var xs = new int[] {11,100,22};
        ref int n = ref (array ? ref xs[1] : ref cell.n);
        int before = calls;
        try { update(ref n); if (fails) throw new Exception("missing fault"); }
        catch (Exception error) when (fails && error.Message == "mark") {}
        if (calls != before + 1 || n != 101 || xs[1] != (array ? 101 : 100) ||
            cell.n != (array ? 100 : 101) || xs[0] != 11 || xs[2] != 22 ||
            cell.left != 11 || cell.right != 22) throw new Exception("lost cell or neighbour");
    }
    static void Main() {
        locations.Events.During = Compact;
        foreach (bool array in new[]{false,true}) {
            Check(Api.plain, false, array);
            Check(Api.closure, false, array);
            Check(Api.field, false, array);
            Check(Api.cleanup, true, array);
        }
        if (Api.read(31) != 31 || calls != 9) throw new Exception("read");
    }
}`;
