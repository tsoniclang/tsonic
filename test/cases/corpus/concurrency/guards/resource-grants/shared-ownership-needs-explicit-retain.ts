

    function use(x:owned<Shared<int32>>):void {}
    function f():void { const s = new Shared<int32>(1); use(s); }export function main(): void {}