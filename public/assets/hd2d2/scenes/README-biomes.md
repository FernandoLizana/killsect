# Guía para añadir un bioma

El arte de reemplazo se activa cuando `manifest.json` incluye una entrada en `scenes` con `file: "scenes/<id>/scene.json"`. Si no existe esa entrada o falta una imagen opcional, el juego usa en silencio el bioma derivado de su escena base.

## Archivos

| Archivo | Tamaño / escala | Uso |
| --- | --- | --- |
| `scene.json` | Metadatos de la escena | La entrada del manifiesto apunta a este archivo; en `fx` se indican archivo, dimensiones y velocidad de cada animación. La iluminación y el terreno se definen en `src/fx/biomes.ts`. |
| `sky.png`, `far.png` | `640 × 360` px; escala de píxel `3×` | Cielo y silueta lejana; mosaico horizontal. |
| `mid1.png`, `mid2.png`, `near.png`, `front.png` | `960 × 540` px; escala de píxel `2×` | Capas de profundidad; mosaico horizontal. `front.png` es el primer plano. |
| `mid1_n.png`, `mid2_n.png`, `near_n.png`, `front_n.png` | El mismo tamaño que la capa correspondiente; `2×` | Normales opcionales para iluminación `Light2D`; convención OpenGL, verde hacia arriba. |
| `mid1_e.png`, `mid2_e.png`, `near_e.png`, `front_e.png` | El mismo tamaño que la capa correspondiente; `2×` | Emisión opcional, con transparencia. |
| `props.png`, `props.json` | Atlas empaquetado de tamaño libre; escala de píxel `2×` | Props de superficie y sus rectángulos/pivotes en formato Phaser JSON Hash. |
| `props_n.png`, `props_e.png` | El mismo tamaño que `props.png`; `2×` | Normales y emisión opcionales del atlas de props. |
| `terrain_inner.png`, `terrain_inner_n.png` | `256 × 256` px, repetible; escala de terreno `1×` | Textura interior y normal. |
| `terrain_crust.png`, `terrain_crust_n.png` | `256 × 57` px, repetible horizontalmente; escala de terreno `1×` | Piel de superficie y normal. Define `surfaceRow` y `solidTo` en el bioma. |
| `fx/<nombre>.png` | Por fotograma, `8–16` px; `2–4` fotogramas contiguos horizontalmente | Hojas de partículas ambientales; usa los nombres `fx` declarados por el bioma. |
| `fx/cloud0.png`, `fx/cloud1.png`, `fx/cloud2.png` | Un fotograma, aproximadamente `72–140 × 30–48` px; escala de píxel `2×` | Nubes opcionales en mosaico. |

Usa transparencia para las siluetas y emisión, bordes repetibles en las capas y texturas de terreno, y píxeles enteros sin suavizado. Las normales deben conservar el tamaño y la silueta alfa de su textura base. Mantén las hojas de animación en filas horizontales y el arte en el estilo pixelado original del proyecto.