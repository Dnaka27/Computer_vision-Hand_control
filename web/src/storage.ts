/** localStorage pode estar bloqueado ou cheio; nesse caso os valores valem só nesta visita. */
const memory = new Map<string, string>()

export function read(key: string) {
  try {
    return memory.get(key) ?? localStorage.getItem(key)
  } catch {
    return memory.get(key) ?? null
  }
}

export function write(key: string, value: string) {
  memory.set(key, value)
  try {
    localStorage.setItem(key, value)
  } catch {
    // fica só na memória
  }
}
