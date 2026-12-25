/** `localStorage` for a browser that may refuse it, or have no room left. Refusing reads as empty; `keep` says whether it worked. */
export const shelf = {
  read(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  keep(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      return true
    } catch {
      return false
    }
  },
}
