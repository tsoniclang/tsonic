function nested(lock:Mutex<int32>):void {
    using second=lock.lock();
    second.value=10;
}
export function main():void {
    const owner=new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const alias=copy(owner);
    alias.value.store(12);
    if(owner.value.load()!==12 || owner.value.compareExchange(0,2)!==12 || alias.value.load()!==12) throw new Error("mismatch");
    if(alias.value.compareExchange(12,3)!==12 || owner.value.load()!==3) throw new Error("match");
    const mutex=new Mutex<int32>(3);
    let failed=false;
    try {
        using guard=mutex.lock();
        guard.value=9;
        nested(mutex);
    } catch (e) {failed=true;}
    if(!failed) throw new Error("reentry");
    {
        using held=mutex.lock();
        if(held.value!==9) throw new Error("unwind");
        held.value+=2;
    }
    using again=mutex.lock();
    if(again.value!==11) throw new Error("normal");
}
