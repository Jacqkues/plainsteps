/** What a step needs from the page. Both modes implement it, so a .feature never knows which one runs. */
export interface Driver {
  goto(path: string): Promise<void>
  type(label: string, text: string): Promise<void>
  choose(label: string, option: string): Promise<void>
  setChecked(label: string, checked: boolean): Promise<void>
  press(name: string): Promise<void>
  pressOn(row: string, button: string): Promise<void>
  open(path: string): Promise<void>
  expectValue(label: string, value: string): Promise<void>
  expectChecked(label: string, checked: boolean): Promise<void>
  expectDisabled(label: string, disabled: boolean): Promise<void>
  see(text: string, visible: boolean): Promise<void>
}

export type Mode = "bridge" | "real"

/** Splits "Notifications > Email > Weekly digest" into places and the target. */
export function splitPath(path: string): { places: string[]; target: string } {
  const parts = path.split(">").map((part) => part.trim()).filter(Boolean)
  return { places: parts.slice(0, -1), target: parts.at(-1) ?? path }
}
