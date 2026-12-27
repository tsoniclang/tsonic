

    @reference class File {}
    function consume(x:owned<File>):void {}
    function leak():()=>void { const v=new File(); return move(() => { consume(move(v)); }); }export function main(): void {}