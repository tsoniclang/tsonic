type Yep=A<Good<string>>;type Via<R extends Show & I<string>>=A<R>;interface I<X>{}interface Show{show():int32;}
    class Good<T> implements I<T>,Show{show():int32{return 2;}}
    class Fake{show():int32{return 2;}}
    class A<T extends I<string> & Show>{}export function main(): void {}