const STORAGE_KEY = 'constructor:newYearMod'

export function readNewYearPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveNewYearPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // Режим работает и при недоступном localStorage.
  }
}
