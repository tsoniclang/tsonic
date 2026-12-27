

    function f(m:Mutex<int32>):()=>int32 { using a=m.lock(); return () => a.value; }export function main(): void {}