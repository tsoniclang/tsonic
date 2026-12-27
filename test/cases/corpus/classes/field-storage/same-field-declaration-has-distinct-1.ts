class Box<T extends ImplicitlyCopyable>{field:T|null;constructor(v:T|null){this.field=v;}}function read(a:Box<boolean>|Box<int32>):int32{
        if(is<Box<boolean>>(a)){if(a.field===null)return 2;if(a.field)return 3;}
        else{if(a.field===null)return 4;return a.field;}
        return 5;
    }export function main(): void {}