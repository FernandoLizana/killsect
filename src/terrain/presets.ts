export const presets = {
  small: { name: 'Pebble', radius: 270, noise: 0.75, caves: 0.66, gravityStrength: 1050, palette: [105, 91, 83] },
  medium: { name: 'Moss Moon', radius: 370, noise: 1, caves: 0.62, gravityStrength: 800, palette: [82, 105, 82] },
  large: { name: 'Dust Giant', radius: 440, noise: 1.3, caves: 0.58, gravityStrength: 550, palette: [119, 90, 75] },
} as const;