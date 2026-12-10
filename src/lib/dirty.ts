let dirty = false;
export function setDirty(v: boolean) {
  dirty = v;
}
export function isDirty() {
  return dirty;
}
