
    import { double } from "./math.js";
    interface Shape { area():int32; }
    class Tile implements Shape { area():int32 { return 2; } }
    class Marker { @drop stop(this:mut<Marker>):void {} }
    class Action { @finish run(this:owned<Action>):void {} }
    function measure<T extends Shape>(x:T):int32 { return x.area(); }
    function apply<T extends Shape>(x:T):int32 { return measure(x); }
    function read(x:Shape):int32 { return x.area(); }
    function call(f:()=>int32):int32 { return f(); }
    function choose(a:mut<int32>, b:mut<int32>, flag:boolean):mut<int32,a|b> {
        if (flag) return a;
        return b;
    }
    function edit(x:mut<int32>):void { x+=1; }
    export function main():void {
        const marker = new Marker();
        const action = new Action();
        move(action).run();
        let a = apply(new Tile());
        let b = read(new Tile());
        edit(choose(a,b,true));
        try { double(call(() => 2)); } finally { const inner = new Marker(); }
    }
