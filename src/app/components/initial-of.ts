// Reads a prop or state once, when the component is created. Reading it inside the closure
// states the intent (a value fixed for the component's lifetime, or a seed for local state) and
// keeps svelte's state_referenced_locally warning quiet without an ignore at every site.
export function initialOf<T>(read: () => T): T {
  return read();
}
