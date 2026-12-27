
        @reference class Box { item:int8; constructor(item:int8) { this.item = item; } }
        function store(x:owned<int8>):int8 { new Box(x); return x; }
        function use<T>(op:(v:owned<T>)=>T, v:owned<T>):origins<T,v> { return op(move(v)); }
        function run(x:int8):int8 { return use(store,x); }export function main(): void {}