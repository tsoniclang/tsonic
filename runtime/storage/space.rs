use std::mem::MaybeUninit;

// The release plan owns destruction. Rust never drops a partially initialized slot.
#[repr(transparent)]
pub struct Space<T>(MaybeUninit<T>);

impl<T> Space<T> {
    pub const fn new() -> Self { Self(MaybeUninit::uninit()) }

    pub fn at(&mut self) -> *mut T { self.0.as_mut_ptr() }

    pub fn fill(&mut self, value: T) { self.0.write(value); }

    /// # Safety
    /// The slot must be completely initialized and becomes empty after the move.
    pub unsafe fn take(&mut self) -> T { unsafe { self.0.assume_init_read() } }
}

impl<T> Default for Space<T> {
    fn default() -> Self { Self::new() }
}

// An immutable program constant can contain a plain function whose
// environment pointer is null. Its type alone cannot express that fact.
#[repr(transparent)]
pub struct Fixed<T>(T);

unsafe impl<T> Sync for Fixed<T> {}
unsafe impl<T> Send for Fixed<T> {}

impl<T> Fixed<T> {
    /// # Safety
    /// The entire value must be immutable, safe to move and read on any
    /// thread, and independent of local storage. All functions must be plain.
    /// This constructor is only for constants verified by the compiler.
    pub const unsafe fn new(value: T) -> Self { Self(value) }

    pub fn get(&'static self) -> &'static T { &self.0 }
}

#[cfg(test)]
mod constants {
    use super::*;
    use std::sync::LazyLock;

    static NAMES: LazyLock<Fixed<Vec<crate::Text>>> =
        LazyLock::new(|| unsafe { Fixed::new(vec![crate::Text::literal("text")]) });

    #[test]
    fn readers_share_storage() {
        assert!(std::ptr::eq(NAMES.get(), NAMES.get()));
    }
}

/// A value with one or more internal loans. The safe interface keeps
/// those loans alive even if the stored Rust representation is a pointer.
#[repr(transparent)]
pub struct Borrowed<'a, T> {
    value: T,
    lifetime: std::marker::PhantomData<&'a mut ()>,
}

impl<'a, T> Borrowed<'a, T> {
    /// # Safety
    /// Every internal loan must be valid with its original access for 'a.
    pub unsafe fn bind(value: T) -> Self {
        Self { value, lifetime: std::marker::PhantomData }
    }

    /// # Safety
    /// An adapter may inspect the storage only while the wrapper is live.
    /// Every loan that escapes must carry its provider lifetime.
    pub unsafe fn project(&self) -> &T { &self.value }

    /// # Safety
    /// The receiving adapter must enforce the same origin contract.
    pub unsafe fn transfer(self) -> T { self.value }
}

impl<T> Borrowed<'_, crate::Owned<T>> {
    pub fn release(self) -> Result<(), crate::Failure> { self.value.release() }
}
