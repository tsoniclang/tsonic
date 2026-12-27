

    function f(m:Mutex<int32>):mut<int32,m> { using a=m.lock(); return a.value; }export function main(): void {}