

    function f(m:Mutex<int32>):void { using a = m.lock(); using b = m.lock(); }export function main(): void {}