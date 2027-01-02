#![forbid(unsafe_code)]

// Each static obligation borrows the driver or needs no runtime input.
// Independent obligations compose without equating their context types.
pub trait Context<'a, E>: Copy {
    fn from_executor(executor: &'a E) -> Self;
}

impl<'a, E> Context<'a, E> for () {
    #[inline] fn from_executor(_: &'a E) -> Self {}
}

impl<'a, E> Context<'a, E> for &'a E {
    #[inline] fn from_executor(executor: &'a E) -> Self { executor }
}

impl<'a, E: 'a, A: Context<'a, E>, B: Context<'a, E>> Context<'a, E> for (A, B) {
    #[inline] fn from_executor(executor: &'a E) -> Self {
        (A::from_executor(executor), B::from_executor(executor))
    }
}

// Invoked only at a release selected by Program. These implementations never
// run from Drop. Rust still owns the storage left after each explicit release.
// The default covers runtime implementations. A generated local marker
// lets the consumer supply an operation on an exact foreign subject.
pub trait Release<W = ()> {
    fn release(self);
}

impl<T: Release<W>, W> Release<W> for std::cell::UnsafeCell<T> {
    fn release(self) { <T as Release<W>>::release(self.into_inner()); }
}

impl<T: Release<W>, W> Release<W> for Option<T> {
    fn release(self) {
        if let Some(item) = self { <T as Release<W>>::release(item); }
    }
}

impl<T: Release<W>, W> Release<W> for Vec<T> {
    fn release(mut self) { crate::list::clear_releasing::<T, W>(&mut self); }
}

impl<T: Release<W>, W, const N: usize> Release<W> for [T; N] {
    fn release(self) {
        for item in self.into_iter().rev() { <T as Release<W>>::release(item); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::list;
    use std::cell::RefCell;
    use std::rc::Rc;

    struct Log(u32, Rc<RefCell<Vec<u32>>>);

    impl Release for Log {
        fn release(self) { self.1.borrow_mut().push(self.0); }
    }

    #[test]
    fn cell_releases_its_only_owner() {
        let seen = Rc::new(RefCell::new(Vec::new()));
        std::cell::UnsafeCell::new(Log(3, seen.clone())).release();
        assert_eq!(*seen.borrow(), [3]);
    }

    #[test]
    fn cell_forwards_the_payload_witness() {
        use std::cell::UnsafeCell;

        struct Witness;
        struct Item<'a>(&'a RefCell<Vec<u32>>);
        impl Release<Witness> for Item<'_> {
            fn release(self) { self.0.borrow_mut().push(1); }
        }
        impl TryRelease<Witness> for Item<'_> {
            fn try_release(self) -> Result<(), Failure> {
                self.0.borrow_mut().push(2);
                Ok(())
            }
        }

        let seen = RefCell::new(Vec::new());
        Release::<Witness>::release(UnsafeCell::new(Item(&seen)));
        TryRelease::<Witness>::try_release(UnsafeCell::new(Item(&seen))).unwrap();
        assert_eq!(*seen.borrow(), [1, 2]);
        Release::release(UnsafeCell::new(1_u32));
        TryRelease::try_release(UnsafeCell::new(2_u32)).unwrap();
    }

    #[test]
    fn release_nested_owners_once_in_reverse_order() {
        let seen = Rc::new(RefCell::new(Vec::new()));
        let log = |n| Log(n, seen.clone());
        let mut items = vec![Some([log(1), log(2)]), None, Some([log(3), log(4)])];
        std::mem::replace(&mut items[0], Some([log(5), log(6)])).release();
        let mut list = vec![items];
        list::clear_releasing(&mut list);
        assert!(list.is_empty());
        assert_eq!(*seen.borrow(), [2, 1, 4, 3, 6, 5]);
    }
}

use crate::Failure;

/// A shared operation may end both plain and fallible values. An error
/// consumes the owner too, so continue with the remaining owners.
///
/// A class with a release hook needs its own selected implementation.
///
/// ```compile_fail,E0277
/// struct Resource;
/// impl Resource { fn close(self) {} }
/// tsonic_runtime::TryRelease::try_release(Resource).unwrap();
/// ```
pub trait TryRelease<W = ()> {
    fn try_release(self) -> Result<(), Failure>;
}

// The parameter owns the leaf until the call returns. Only these concrete
// types can discharge either operation by native destruction.
macro_rules! leaf {
    ($($ty:ty),+ $(,)?) => {
        $(
            impl Release for $ty {
                #[inline]
                fn release(self) {}
            }
            impl TryRelease for $ty {
                #[inline]
                fn try_release(self) -> Result<(), Failure> { Ok(()) }
            }
        )+
    };
}

leaf!(
    (), bool, char, String,
    i8, i16, i32, i64, i128, isize,
    u8, u16, u32, u64, u128, usize,
    crate::F16, crate::BF16, f32, f64,
);

pub fn remember(pending: &mut Result<(), Failure>, next: Result<(), Failure>) {
    if next.is_err() { *pending = next; }
}

pub(crate) fn finish<T: TryRelease<W>, W>(items: impl Iterator<Item = T>) -> Result<(), Failure> {
    let mut pending = Ok(());
    for item in items {
        remember(&mut pending, <T as TryRelease<W>>::try_release(item));
    }
    pending
}

impl<T: TryRelease<W>, W> TryRelease<W> for std::cell::UnsafeCell<T> {
    fn try_release(self) -> Result<(), Failure> { <T as TryRelease<W>>::try_release(self.into_inner()) }
}

impl<T: TryRelease<W>, W> TryRelease<W> for Option<T> {
    fn try_release(self) -> Result<(), Failure> {
        self.map_or(Ok(()), <T as TryRelease<W>>::try_release)
    }
}

impl<T: TryRelease<W>, W> TryRelease<W> for Vec<T> {
    fn try_release(self) -> Result<(), Failure> { finish::<T, W>(self.into_iter().rev()) }
}

impl<T: TryRelease<W>, W, const N: usize> TryRelease<W> for [T; N] {
    fn try_release(self) -> Result<(), Failure> { finish::<T, W>(self.into_iter().rev()) }
}

#[cfg(test)]
mod failures {
    use super::*;
    use crate::list;
    use std::cell::RefCell;

    #[derive(Clone)]
    struct Item<'a>(&'a RefCell<Vec<&'static str>>, &'static str);

    impl TryRelease for Item<'_> {
        fn try_release(self) -> Result<(), Failure> {
            self.0.borrow_mut().push(self.1);
            Err(Failure::new("cleanup", self.1))
        }
    }

    #[test]
    fn open_caller_ends_default_and_marked_containers() {
        fn end<T: TryRelease<W>, W>(value: Option<Vec<T>>) -> Result<(), Failure> {
            <Option<Vec<T>> as TryRelease<W>>::try_release(value)
        }
        struct Tag;
        struct Leaf<'a>(&'a RefCell<Vec<u32>>, u32);
        impl TryRelease<Tag> for Leaf<'_> {
            fn try_release(self) -> Result<(), Failure> {
                self.0.borrow_mut().push(self.1);
                if self.1 == 2 { Err(Failure::new("cleanup", "second")) } else { Ok(()) }
            }
        }
        end::<u32, ()>(Some(vec![1, 2, 3])).unwrap();
        let trace = RefCell::new(vec![]);
        let items = vec![Leaf(&trace, 1), Leaf(&trace, 2), Leaf(&trace, 3)];
        assert_eq!(end::<_, Tag>(Some(items)).unwrap_err().place(), "second");
        assert_eq!(*trace.borrow(), [3, 2, 1]);
    }

    #[test]
    fn container_witness_preserves_order_and_last_failure() {
        struct Witness;
        #[derive(Clone)]
        struct Mark<'a>(&'a RefCell<Vec<&'static str>>, &'static str);
        impl TryRelease<Witness> for Mark<'_> {
            fn try_release(self) -> Result<(), Failure> {
                self.0.borrow_mut().push(self.1);
                Err(Failure::new("cleanup", self.1))
            }
        }
        let trace = RefCell::new(vec![]);
        let mark = |s| Mark(&trace, s);
        let rows = vec![[Some(mark("one")), None], [Some(mark("two")), Some(mark("three"))]];
        let result = TryRelease::<Witness>::try_release(std::cell::UnsafeCell::new(rows));
        assert_eq!(result.unwrap_err().place(), "one");
        assert_eq!(*trace.borrow(), ["three", "two", "one"]);
        let mut rest = vec![Some(mark("four")), Some(mark("five"))];
        assert_eq!(list::resize_try::<_, Witness>(&mut rest, 1, None).unwrap_err().place(), "five");
        assert_eq!(list::clear_try::<_, Witness>(&mut rest).unwrap_err().place(), "four");
        assert_eq!(*trace.borrow(), ["three", "two", "one", "five", "four"]);
    }

    #[test]
    fn cell_propagates_payload_failure_once() {
        let trace = RefCell::new(vec![]);
        let cell = std::cell::UnsafeCell::new(Item(&trace, "cell"));
        assert!(cell.try_release().is_err());
        assert_eq!(*trace.borrow(), ["cell"]);
    }

    #[test]
    fn replacement_and_reverse_release() {
        let trace = RefCell::new(vec![]);
        let mut entries = vec![Item(&trace, "old"), Item(&trace, "second")];
        let retired = std::mem::replace(&mut entries[0], Item(&trace, "new"));
        assert!(retired.try_release().is_err());
        let mut items = vec![Some(entries)];
        let failure = list::clear_try(&mut items).unwrap_err();
        assert!(items.is_empty());
        assert_eq!(failure.place(), "new");
        assert_eq!(*trace.borrow(), ["old", "second", "new"]);
    }

    #[test]
    fn shrinking_keeps_the_prefix_and_reports_the_last_failure() {
        let trace = RefCell::new(vec![]);
        let mut items = vec![Item(&trace, "keep"), Item(&trace, "b"), Item(&trace, "c")];
        let fill = Item(&trace, "fill");
        let failure = list::resize_try(&mut items, 1, &fill).unwrap_err();
        assert_eq!(failure.place(), "b");
        assert_eq!(*trace.borrow(), ["c", "b"]);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].1, "keep");
        list::resize_try(&mut items, 2, &fill).unwrap();
        assert_eq!(items[1].1, "fill");
        assert_eq!(*trace.borrow(), ["c", "b"]);
    }

    #[test]
    fn a_later_failure_replaces_the_previous_error() {
        let mut pending = Err(crate::fault::Failure::new("The index is out of range", "first"));
        remember(&mut pending, Err(Failure::new("failure", "hook")));
        remember(&mut pending, Ok(()));
        assert_eq!(pending.unwrap_err().place(), "hook");
    }
}

/// A Rust caller owns the result until it explicitly releases it, moves
/// it into a generated adapter, or lets it fall out of scope.
pub struct Owned<T> {
    value: Option<T>,
    finish: fn(T) -> Result<(), Failure>,
}

impl<T> Owned<T> {
    pub fn new(value: T, finish: fn(T) -> Result<(), Failure>) -> Self {
        Self { value: Some(value), finish }
    }

    pub fn get(&self) -> &T { self.value.as_ref().unwrap() }

    pub fn get_mut(&mut self) -> &mut T { self.value.as_mut().unwrap() }

    /// The receiving adapter takes over the complete planned release.
    #[must_use]
    pub fn transfer(mut self) -> T { self.value.take().unwrap() }

    pub fn release(mut self) -> Result<(), Failure> {
        (self.finish)(self.value.take().unwrap())
    }
}

impl<T> Drop for Owned<T> {
    fn drop(&mut self) {
        if let Some(value) = self.value.take() {
            if let Err(error) = (self.finish)(value) {
                crate::start::unhandled(error);
            }
        }
    }
}

/// The same owner for a value whose release needs an executor. It keeps a
/// clone of the executor of the entry that made the value.
pub struct OwnedWith<T: TryReleaseWith<E>, E> {
    value: Option<T>,
    executor: E,
}

impl<T: TryReleaseWith<E>, E> OwnedWith<T, E> {
    pub fn new(value: T, executor: E) -> Self {
        Self { value: Some(value), executor }
    }

    pub fn get(&self) -> &T { self.value.as_ref().unwrap() }

    pub fn get_mut(&mut self) -> &mut T { self.value.as_mut().unwrap() }

    /// The receiving adapter takes over the complete planned release.
    #[must_use]
    pub fn transfer(mut self) -> T { self.value.take().unwrap() }

    pub fn release(mut self) -> Result<(), Failure> {
        self.value.take().unwrap().try_release_with(&self.executor)
    }
}

impl<T: TryReleaseWith<E>, E> Drop for OwnedWith<T, E> {
    fn drop(&mut self) {
        if let Some(value) = self.value.take() {
            if let Err(error) = value.try_release_with(&self.executor) {
                crate::start::unhandled(error);
            }
        }
    }
}

#[cfg(test)]
mod public_owners {
    use super::*;
    use std::{cell::Cell, rc::Rc};

    fn finish(log: Rc<Cell<usize>>) -> Result<(), Failure> {
        log.set(log.get() + 1);
        Ok(())
    }

    #[test]
    fn exactly_one_release_path() {
        let log = Rc::new(Cell::new(0));
        drop(Owned::new(log.clone(), finish));
        Owned::new(log.clone(), finish).release().unwrap();
        let value = Owned::new(log.clone(), finish).transfer();
        assert_eq!(log.get(), 2);
        finish(value).unwrap();
        assert_eq!(log.get(), 3);
    }

    #[test]
    fn explicit_failure_returns_to_the_owner() {
        fn fail(_: ()) -> Result<(), Failure> {
            Err(Failure::new("release", "entry"))
        }
        let failure = Owned::new((), fail).release().unwrap_err();
        assert_eq!(failure.place(), "entry");
    }

    struct Ending(Rc<Cell<usize>>, bool);

    impl TryReleaseWith<usize> for Ending {
        fn try_release_with(self, executor: &usize) -> Result<(), Failure> {
            self.0.set(self.0.get() + executor);
            if self.1 { Err(Failure::new("release", "entry")) } else { Ok(()) }
        }
    }

    #[test]
    fn exactly_one_release_path_with_an_executor() {
        let log = Rc::new(Cell::new(0));
        drop(OwnedWith::new(Ending(log.clone(), false), 1));
        assert_eq!(log.get(), 1);
        OwnedWith::new(Ending(log.clone(), false), 10).release().unwrap();
        assert_eq!(log.get(), 11);
        let value = OwnedWith::new(Ending(log.clone(), false), 100).transfer();
        assert_eq!(log.get(), 11);
        value.try_release_with(&100).unwrap();
        assert_eq!(log.get(), 111);
        let failure = OwnedWith::new(Ending(log.clone(), true), 1000).release().unwrap_err();
        assert_eq!(failure.place(), "entry");
        assert_eq!(log.get(), 1111);
    }
}

impl<T> Release for crate::Empty<T> {
    fn release(self) {}
}

impl<T> TryRelease for crate::Empty<T> {
    fn try_release(self) -> Result<(), Failure> { Ok(()) }
}

// §10.2.1. Only selected ends have an executor input. No owner holds it.
pub trait ReleaseWith<E> {
    fn release_with(self, executor: &E);
}

pub trait TryReleaseWith<E> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure>;
}

impl<T: ReleaseWith<E>, E> ReleaseWith<E> for Option<T> {
    fn release_with(self, executor: &E) {
        if let Some(item) = self { item.release_with(executor); }
    }
}

impl<T: TryReleaseWith<E>, E> TryReleaseWith<E> for Option<T> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        self.map_or(Ok(()), |item| item.try_release_with(executor))
    }
}

fn finish_with<T: TryReleaseWith<E>, E>(items: impl Iterator<Item = T>, executor: &E) -> Result<(), Failure> {
    let mut pending = Ok(());
    for item in items { remember(&mut pending, item.try_release_with(executor)); }
    pending
}

impl<T: ReleaseWith<E>, E> ReleaseWith<E> for Vec<T> {
    fn release_with(self, executor: &E) {
        for item in self.into_iter().rev() { item.release_with(executor); }
    }
}

impl<T: TryReleaseWith<E>, E> TryReleaseWith<E> for Vec<T> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        finish_with(self.into_iter().rev(), executor)
    }
}

impl<T: ReleaseWith<E>, E, const N: usize> ReleaseWith<E> for [T; N] {
    fn release_with(self, executor: &E) {
        for item in self.into_iter().rev() { item.release_with(executor); }
    }
}

impl<T: TryReleaseWith<E>, E, const N: usize> TryReleaseWith<E> for [T; N] {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        finish_with(self.into_iter().rev(), executor)
    }
}

impl<T: ReleaseWith<E>, E> ReleaseWith<E> for std::cell::UnsafeCell<T> {
    fn release_with(self, executor: &E) { self.into_inner().release_with(executor); }
}

impl<T: TryReleaseWith<E>, E> TryReleaseWith<E> for std::cell::UnsafeCell<T> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        self.into_inner().try_release_with(executor)
    }
}

impl<T: ReleaseWith<E>, E> ReleaseWith<E> for crate::Block<T> {
    fn release_with(self, executor: &E) { self.into_inner().release_with(executor); }
}

impl<T: TryReleaseWith<E>, E> TryReleaseWith<E> for crate::Block<T> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        self.into_inner().try_release_with(executor)
    }
}

/// An uncalled native closure owns the same release as an invoked one.
/// Only a consuming arrow removes the function, immediately before its call.
pub struct Held<F>(Owned<F>);

impl<F: TryRelease> Held<F> {
    pub fn new(function: F) -> Self { Self(Owned::new(function, TryRelease::try_release)) }
    pub fn function(&self) -> &F { self.0.get() }
    pub fn take(mut self) -> F { self.0.value.take().unwrap() }
}
