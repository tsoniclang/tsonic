class Counter {
    private value:int32;
    constructor(x:int32){this.value=x;}
    private read(this:Counter, extra:int32):int32{return this.value+extra;}
    public valueOf():int32{return ((this.read))(2);}
    static build(x:int32):Counter{return new Counter(x);}
}function f(c:Counter):void{c.valueOf(true);}export function main(): void {}