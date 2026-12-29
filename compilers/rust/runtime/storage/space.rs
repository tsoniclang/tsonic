#![forbid(unsafe_code)]

#[cfg(test)]
mod constants {
    use std::sync::LazyLock;

    static NAMES: LazyLock<Vec<crate::Text>> = LazyLock::new(|| vec![crate::Text::literal("text")]);

    #[test]
    fn readers_share_storage() {
        assert!(std::ptr::eq(&*NAMES, &*NAMES));
    }
}

/// The stored value carries its own references. It must outlive the
/// public loan, including every projection of a contained aggregate.
#[repr(transparent)]
pub struct Borrowed<'a, T: 'a> {
    value: T,
    lifetime: std::marker::PhantomData<&'a mut ()>,
}

impl<'a, T: 'a> Borrowed<'a, T> {
    pub fn bind(value: T) -> Self { Self { value, lifetime: std::marker::PhantomData } }
    pub fn project(&self) -> &T { &self.value }
    pub fn project_mut(&mut self) -> &mut T { &mut self.value }

    #[must_use]
    pub fn transfer(self) -> T { self.value }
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
