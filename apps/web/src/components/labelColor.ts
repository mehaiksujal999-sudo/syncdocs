// Keep the person's hue while limiting the luminance under white initials and caret labels.
export function labelColor(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return '#3755d4'
  const rgb = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16))
  const scale = Math.min(1, 117 / Math.max(...rgb))
  return 'rgb(' + rgb.map((n) => Math.floor(n * scale)).join(',') + ')'
}
