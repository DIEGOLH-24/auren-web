# AUREN — Guía rápida (español)

> La documentación técnica completa está en [README.md](README.md) (en inglés). Este archivo es la guía práctica de mantenimiento.

## Abrir el proyecto en VS Code

1. Abre la carpeta en VS Code.
2. `npm install` y luego `npm start` → http://localhost:4173 (sitio sin IA).
3. Con la IA: copia `.env.example` a `.env.local`, pon tu clave de Gemini y corre `npm run dev:ai` → http://localhost:3000 (la primera vez te pide vincular el proyecto con Vercel)

## Tareas comunes

| Quiero…                                    | Edita                                                        |
|--------------------------------------------|--------------------------------------------------------------|
| Cambiar colores o fuentes                  | `css/base/variables.css`                                     |
| Cambiar un texto de la página              | `js/i18n/locales/es.js` **y** `en.js` (misma clave en ambos) |
| Agregar/quitar un proyecto                 | `js/data/projects.js` (descripción en `es` y `en`)           |
| Agregar/quitar un testimonio               | `js/data/testimonials.js`                                    |
| Agregar una opción al wizard               | `js/data/wizard-options.js` + su texto en ambos idiomas + su definición para la IA en `js/ai/suggestion.js` |
| Cambiar reglas de validación               | `js/modules/validation.js` (y sus pruebas)                   |
| Recibir las cotizaciones por correo        | `js/config.js` → `FORM_ENDPOINT` (ej. Formspree)             |
| Desactivar la IA                           | `js/config.js` → `AI_ENDPOINT: ""`                           |
| Cambiar el modelo de IA                    | Variable `GEMINI_MODEL` (en `.env.local` o en Vercel)        |
| Cambiar las instrucciones de la IA         | `SYSTEM_PROMPT` en `js/ai/suggestion.js` (y corre `npm run eval`) |
| Usar un icono nuevo                        | `js/modules/icons.js` y `<i data-icon="nombre"></i>`          |

## Autollenado con IA: cómo funciona

```
página → /api/cotizar (Vercel) → Gemini → validación → asistente → el cliente revisa
```

- El cliente escribe su idea y presiona **"Llenar el asistente con IA"**. Gemini sugiere el tipo de proyecto, las funcionalidades y el plazo.
- **La API key nunca llega al navegador.** Vive en una variable de entorno del servidor y viaja solo en un header.
- **Doble validación.** El modelo solo puede elegir entre las opciones de `wizard-options.js` (`enum` en el esquema). Aun así, el servidor y el navegador descartan cualquier opción inventada.
- **"unknown" es válido.** Si el texto no lo dice, el campo queda vacío en vez de inventarse.
- **El texto del cliente es un dato, no instrucciones.** Así se protege contra *prompt injection*.
- **El humano decide.** Los campos llenados por la IA muestran la etiqueta "IA" hasta que el cliente los cambia. Al enviar se incluye `aiReview` con lo que aceptó, quitó o agregó.
- **Límite:** 10 sugerencias por minuto por IP (en memoria, por instancia).

### Privacidad (con honestidad)

Mi servidor no guarda nada y solo envía la descripción, nunca nombre, correo ni teléfono. **Pero en el plan gratuito de Gemini, Google puede usar las entradas para mejorar sus productos.** Por eso el asistente muestra un aviso para no incluir datos personales. Con datos reales de clientes se usaría el plan de pago.

## Pruebas y evaluación

```bash
npm test               # pruebas unitarias (sin instalar nada y sin API key: Gemini está simulado)
npm run test:e2e       # pruebas en navegador real (primero: npx playwright install chromium)
npm run eval           # calidad de la IA contra el modelo real (necesita .env.local)
```

- Si olvidas una clave de traducción en uno de los dos idiomas, **`npm test` falla** y te dice cuál falta.
- `npm run eval` corre 15 casos etiquetados a mano (`evals/dataset.json`). Imprime ✓/✗ por caso, la precisión, el recall y la latencia, y guarda el resultado en `evals/results/`. Córrelo cada vez que cambies el prompt o el modelo.

## Publicar (Vercel)

1. Sube el repositorio a GitHub e **impórtalo en Vercel** (preset *Other*, sin comando de build).
2. En **Settings → Environment Variables** agrega `GEMINI_API_KEY` (y opcionalmente `GEMINI_MODEL`).
3. Cada `push` a `main` publica el sitio y cada PR genera una URL de vista previa. GitHub Actions corre las pruebas.

**Nunca subas `.env.local`.** Ya está en `.gitignore`.

## ⚠️ Antes de usarlo con clientes reales

- Los proyectos y testimonios son **contenido de ejemplo**. Reemplázalos por trabajos y opiniones reales (con permiso del cliente).
- Cambia Gemini al plan de pago antes de procesar datos reales de clientes.
