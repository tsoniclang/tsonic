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
