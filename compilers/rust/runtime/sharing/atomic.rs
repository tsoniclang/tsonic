#![forbid(unsafe_code)]

use core::ptr::NonNull;
use std::sync::atomic::{self, Ordering};

pub trait Scalar: Copy {
    type Cell;
    fn create(value: Self) -> Self::Cell;
    fn load(cell: &Self::Cell, order: Ordering) -> Self;
    fn store(cell: &Self::Cell, value: Self, order: Ordering);
    fn swap(cell: &Self::Cell, value: Self, order: Ordering) -> Self;
    fn compare_exchange(
        cell: &Self::Cell, expected: Self, value: Self, success: Ordering, failure: Ordering,
    ) -> Result<Self, Self>;
}

pub type Cell<T> = <T as Scalar>::Cell;

pub trait FetchAdd: Scalar {
    fn fetch_add(cell: &Self::Cell, value: Self, order: Ordering) -> Self;
}

macro_rules! scalar {
    ($ty:ty, $cell:ident) => {
        impl Scalar for $ty {
            type Cell = atomic::$cell;

            #[inline]
            fn create(value: Self) -> Self::Cell {
                Self::Cell::new(value)
            }

            #[inline]
            fn load(cell: &Self::Cell, order: Ordering) -> Self {
                cell.load(order)
            }

            #[inline]
            fn store(cell: &Self::Cell, value: Self, order: Ordering) {
                cell.store(value, order);
            }

            #[inline]
            fn swap(cell: &Self::Cell, value: Self, order: Ordering) -> Self {
                cell.swap(value, order)
            }

            #[inline]
            fn compare_exchange(
                cell: &Self::Cell, expected: Self, value: Self, success: Ordering, failure: Ordering,
            ) -> Result<Self, Self> {
                cell.compare_exchange(expected, value, success, failure)
            }
        }
    };
}

macro_rules! integer {
    ($ty:ty, $cell:ident) => {
        scalar!($ty, $cell);
        impl FetchAdd for $ty {
            #[inline]
            fn fetch_add(cell: &Self::Cell, value: Self, order: Ordering) -> Self {
                cell.fetch_add(value, order)
            }
        }
    };
}

scalar!(bool, AtomicBool);
integer!(u8, AtomicU8);
integer!(u16, AtomicU16);
integer!(u32, AtomicU32);
integer!(u64, AtomicU64);
integer!(i8, AtomicI8);
integer!(i16, AtomicI16);
integer!(i32, AtomicI32);
integer!(i64, AtomicI64);

impl<T> Scalar for NonNull<T> {
    type Cell = atomic::AtomicPtr<T>;

    #[inline]
    fn create(value: Self) -> Self::Cell {
        Self::Cell::new(value.as_ptr())
    }

    #[inline]
    fn load(cell: &Self::Cell, order: Ordering) -> Self {
        NonNull::new(cell.load(order)).expect("non-null atomic pointer")
    }

    #[inline]
    fn store(cell: &Self::Cell, value: Self, order: Ordering) {
        cell.store(value.as_ptr(), order);
    }

    #[inline]
    fn swap(cell: &Self::Cell, value: Self, order: Ordering) -> Self {
        NonNull::new(cell.swap(value.as_ptr(), order)).expect("non-null atomic pointer")
    }

    #[inline]
    fn compare_exchange(
        cell: &Self::Cell, expected: Self, value: Self, success: Ordering, failure: Ordering,
    ) -> Result<Self, Self> {
        let observed = |p| NonNull::new(p).expect("non-null atomic pointer");
        cell.compare_exchange(expected.as_ptr(), value.as_ptr(), success, failure)
            .map(observed)
            .map_err(observed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Ordering::{Acquire, AcqRel, Relaxed, Release, SeqCst};

    #[test]
    fn store_through_shared_loan() {
        let value = bool::create(false);
        bool::store(&value, true, Release);
        assert!(bool::load(&value, Acquire));
        let bits = i64::create(i64::MIN);
        i64::store(&bits, i64::MAX, SeqCst);
        assert_eq!(i64::load(&bits, SeqCst), i64::MAX);
        assert_eq!(i64::fetch_add(&bits, 1, Relaxed), i64::MAX);
        assert_eq!(i64::load(&bits, Relaxed), i64::MIN);
    }

    #[test]
    fn both_comparison_outcomes_keep_the_observed_pointer() {
        let mut a = 1;
        let mut b = 2;
        let x = NonNull::from(&mut a);
        let y = NonNull::from(&mut b);
        let cell = NonNull::create(x);
        assert_eq!(NonNull::compare_exchange(&cell, y, y, AcqRel, Acquire), Err(x));
        assert_eq!(NonNull::compare_exchange(&cell, x, y, Release, Relaxed), Ok(x));
        assert_eq!(<NonNull<_> as Scalar>::swap(&cell, x, Acquire), y);
        assert_eq!(NonNull::load(&cell, SeqCst), x);
    }
}
