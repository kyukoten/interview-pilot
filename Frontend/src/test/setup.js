import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

// Node 26+ defines a global localStorage getter that resolves to undefined without --localstorage-file,
// shadowing jsdom's window.localStorage. Provide an in-memory shim only when unavailable.
if (!globalThis.localStorage || typeof globalThis.localStorage.getItem !== "function") {
    const store = new Map()
    const storageShim = {
        getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
        setItem: (key, value) => { store.set(String(key), String(value)) },
        removeItem: (key) => { store.delete(String(key)) },
        clear: () => { store.clear() },
        key: (i) => [ ...store.keys() ][i] ?? null,
        get length() { return store.size }
    }
    Object.defineProperty(globalThis, "localStorage", { value: storageShim, configurable: true })
    if (typeof window !== "undefined") {
        Object.defineProperty(window, "localStorage", { value: storageShim, configurable: true })
    }
}

afterEach(() => {
    cleanup()
    globalThis.localStorage.clear()
})

if (!window.matchMedia) {
    window.matchMedia = () => ({
        matches: false,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false
    })
}
