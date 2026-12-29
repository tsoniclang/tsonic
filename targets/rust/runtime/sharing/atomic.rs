#![forbid(unsafe_code)]

use std::sync::atomic::{self, Ordering::SeqCst};

pub trait Scalar: Sized {
    type Cell;
    fn create(value: Self) -> Self::Cell;
    fn read(cell: &Self::Cell) -> Self;
    fn write(cell: &Self::Cell, value: Self);
}

pub struct Atomic<T: Scalar>(T::Cell);

pub fn new<T: Scalar>(value: T) -> Atomic<T> { Atomic(T::create(value)) }
pub fn load<T: Scalar>(cell: &Atomic<T>) -> T { T::read(&cell.0) }
pub fn store<T: Scalar>(cell: &Atomic<T>, value: T) { T::write(&cell.0, value); }

macro_rules! scalar {
    ($ty:ty, $cell:ident) => {
        impl Scalar for $ty {
            type Cell = atomic::$cell;
            fn create(value: Self) -> Self::Cell { Self::Cell::new(value) }
            fn read(cell: &Self::Cell) -> Self { cell.load(SeqCst) }
            fn write(cell: &Self::Cell, value: Self) { cell.store(value, SeqCst); }
        }
    };
}

scalar!(bool, AtomicBool);
scalar!(u8, AtomicU8);
scalar!(u16, AtomicU16);
scalar!(u32, AtomicU32);
scalar!(u64, AtomicU64);
scalar!(i8, AtomicI8);
scalar!(i16, AtomicI16);
scalar!(i32, AtomicI32);
scalar!(i64, AtomicI64);

#[test]
fn store_through_shared_loan() {
    let value = new(false);
    store(&value, true);
    assert!(load(&value));
    let bits = new(i64::MIN);
    store(&bits, i64::MAX);
    assert_eq!(load(&bits), i64::MAX);
}
