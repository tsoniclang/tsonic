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
    /// The adapter must keep the value in its wrapper and preserve the
    /// validity of its stored loans for the rest of the wrapper lifetime.
    /// Any loan returned by the adapter must be bounded by this borrow.
    pub unsafe fn project_mut(&mut self) -> &mut T { &mut self.value }

    /// # Safety
    /// The receiving adapter must enforce the same origin contract.
    pub unsafe fn transfer(self) -> T { self.value }
}

impl<T> Borrowed<'_, crate::Owned<T>> {
    pub fn release(self) -> Result<(), crate::Failure> { self.value.release() }
}

// A zero extent carries no element layout dependency. In particular
// Empty<Node> can be a field of Node without an indirection.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub struct Empty<T>(std::marker::PhantomData<fn() -> T>);

impl<T> Empty<T> {
    pub fn into_array(self) -> [T; 0] { self.into() }
    pub fn as_array(&self) -> &[T; 0] { &[] }
    pub fn as_mut_array(&mut self) -> &mut [T; 0] { &mut [] }
    pub const fn new() -> Self { Self(std::marker::PhantomData) }
}

impl<T> Default for Empty<T> {
    fn default() -> Self { Self::new() }
}

impl<T> std::ops::Deref for Empty<T> {
    type Target = [T];
    fn deref(&self) -> &[T] { &[] }
}

impl<T> std::ops::DerefMut for Empty<T> {
    fn deref_mut(&mut self) -> &mut [T] { &mut [] }
}

impl<T> IntoIterator for Empty<T> {
    type Item = T;
    type IntoIter = std::iter::Empty<T>;
    fn into_iter(self) -> Self::IntoIter { std::iter::empty() }
}

impl<T> TryFrom<Vec<T>> for Empty<T> {
    type Error = Vec<T>;
    fn try_from(items: Vec<T>) -> Result<Self, Vec<T>> {
        if items.is_empty() { Ok(Self::new()) } else { Err(items) }
    }
}

impl<T> From<[T; 0]> for Empty<T> {
    fn from(_: [T; 0]) -> Self { Self::new() }
}

impl<T> From<Empty<T>> for [T; 0] {
    fn from(_: Empty<T>) -> Self { [] }
}

#[cfg(test)]
mod empty {
    use super::Empty;

    struct Node {
        children: Empty<Node>,
    }

    #[test]
    fn recursive_element_does_not_need_a_layout() {
        let mut root = Node { children: Empty::new() };
        let slice: &mut [Node] = &mut root.children;
        assert_eq!(slice.len(), 0);
        assert_eq!(size_of::<Node>(), 0);
        assert_eq!(root.children.into_iter().count(), 0);
    }
}

// Only addressable partial objects need this storage. Every armed entry
// refers to one initialized field in the enclosing, stationary Space.
pub struct Fields<const N: usize> {
    parts: [Option<Part>; N],
}

struct Part {
    address: *mut (),
    destroy: unsafe fn(*mut ()),
}

impl Drop for Part {
    fn drop(&mut self) { unsafe { (self.destroy)(self.address) } }
}

impl<const N: usize> Fields<N> {
    pub const fn new() -> Self { Self { parts: [const { None }; N] } }

    /// # Safety
    /// at points into live pinned storage that outlasts this guard. End
    /// tracking before moving or explicitly destroying the field.
    pub unsafe fn write<T>(&mut self, index: usize, at: *mut T, value: T) {
        unsafe fn destroy<T>(at: *mut ()) { unsafe { at.cast::<T>().drop_in_place() } }
        drop(self.parts[index].take());
        unsafe { at.write(value); }
        self.parts[index] = Some(Part { address: at.cast(), destroy: destroy::<T> });
    }

    pub fn take(&mut self, index: usize) { std::mem::forget(self.parts[index].take()); }

    pub fn complete(&mut self) {
        for i in 0..N { self.take(i); }
    }
}

impl<const N: usize> Default for Fields<N> {
    fn default() -> Self { Self::new() }
}

#[cfg(test)]
mod field_tests {
    use super::*;
    use std::rc::Rc;

    #[test]
    fn abandon_replace_and_transfer() {
        let shared = Rc::new(1);
        let mut space = Space::<Rc<i32>>::new();
        let at = space.at();
        {
            let mut fields = Fields::<2>::new();
            unsafe {
                fields.write(1, at, shared.clone());
                fields.write(1, at, shared.clone());
            }
            assert_eq!(Rc::strong_count(&shared), 2);
        }
        assert_eq!(Rc::strong_count(&shared), 1);
        let mut fields = Fields::<2>::new();
        unsafe { fields.write(1, at, shared.clone()); }
        fields.complete();
        drop(fields);
        assert_eq!(Rc::strong_count(&shared), 2);
        drop(unsafe { space.take() });
        assert_eq!(Rc::strong_count(&shared), 1);
    }
}

#[test]
fn native_empty_array_round_trip() {
    struct Element;
    let mut value = Empty::<Element>::from([]);
    let _: &[Element; 0] = value.as_array();
    let _: &mut [Element; 0] = value.as_mut_array();
    let _: [Element; 0] = value.into_array();
}
