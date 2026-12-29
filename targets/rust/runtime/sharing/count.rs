#![forbid(unsafe_code)]

use std::ops::Deref;
use std::{rc, sync};

mod private {
    pub trait Sealed {}
}

// Use the same family for all handles to a payload, including weak handles.
pub trait Count: private::Sealed {
    type Strong<T>: Clone + Deref<Target = T>;
    type Weak<T>: Clone;
    fn new<T>(value: T) -> Self::Strong<T>;
    fn downgrade<T>(value: &Self::Strong<T>) -> Self::Weak<T>;
    fn upgrade<T>(value: &Self::Weak<T>) -> Option<Self::Strong<T>>;
    fn into_inner<T>(value: Self::Strong<T>) -> Option<T>;
}

macro_rules! family {
    ($kind:ident, $lib:ident, $owner:ident) => {
        pub struct $kind;
        impl private::Sealed for $kind {}
        impl Count for $kind {
            type Strong<T> = $lib::$owner<T>;
            type Weak<T> = $lib::Weak<T>;
            fn new<T>(value: T) -> Self::Strong<T> { $lib::$owner::new(value) }
            fn downgrade<T>(value: &Self::Strong<T>) -> Self::Weak<T> {
                $lib::$owner::downgrade(value)
            }
            fn upgrade<T>(value: &Self::Weak<T>) -> Option<Self::Strong<T>> {
                value.upgrade()
            }
            fn into_inner<T>(value: Self::Strong<T>) -> Option<T> {
                $lib::$owner::into_inner(value)
            }
        }
    };
}

family!(Plain, rc, Rc);
family!(Atomic, sync, Arc);
