/** 0-255 each. */
export type Rgb = [r: number, g: number, b: number]

/** Hue 0-360, saturation and value 0-1. */
export interface Hsv {
  h: number
  s: number
  v: number
}

/** "#rgb" or "#rrggbb", "#" optional, as lowercase "#rrggbb". null when it is not a colour. */
export function parseHex(input: string): string | null {
  const digits = input.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, '$&$&')}`
  return null
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

export function rgbToHsv([r, g, b]: Rgb): Hsv {
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  let h = 0
  if (delta) {
    if (max === r) h = ((g - b) / delta + 6) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
  }
  return { h: h * 60, s: max ? delta / max : 0, v: max / 255 }
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const channel = (n: number): number => {
    const k = (n + h / 60) % 6
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))))
  }
  return [channel(5), channel(3), channel(1)]
}

/** The hex value of a colour given as "#rrggbb" or as "var(--token)". */
export function resolveColor(color: string): string | null {
  const token = /^var\((--[\w-]+)\)$/.exec(color.trim())?.[1]
  if (!token) return parseHex(color)
  if (!import.meta.client) return null
  return parseHex(getComputedStyle(document.documentElement).getPropertyValue(token))
}
