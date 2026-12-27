interface I<X>{}interface Show{show():int32;}
    class Good<T> implements I<T>,Show{show():int32{return 2;}}
    class Fake{show():int32{return 2;}}
    class A<T extends I<string> & Show>{}interface Ref<T extends Show>{} class Bad implements Ref<Fake>{}export function main(): void {}