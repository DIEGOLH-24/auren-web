# AUREN — Guía rápida (español)

> La documentación técnica completa está en [README.md](README.md) (en inglés). Este archivo es la guía práctica de mantenimiento.

## Abrir el proyecto en VS Code

1. Abre la carpeta en VS Code.
2. Instala la extensión **Live Server** (VS Code te la sugiere).
3. Clic derecho en `index.html` → **Open with Live Server**.

O con Node: `npm install` y luego `npm start` → http://localhost:4173

## Tareas comunes

| Quiero…                                    | Edita                                                        |
|--------------------------------------------|--------------------------------------------------------------|
| Cambiar colores o fuentes                  | `css/base/variables.css`                                     |
| Cambiar un texto de la página              | `js/i18n/locales/es.js` **y** `en.js` (misma clave en ambos) |
| Agregar/quitar un proyecto                 | `js/data/projects.js` (descripción en `es` y `en`)           |
| Agregar/quitar un testimonio               | `js/data/testimonials.js`                                    |
| Agregar una opción al wizard               | `js/data/wizard-options.js` + su texto en ambos idiomas      |
| Cambiar reglas de validación               | `js/modules/validation.js` (y sus pruebas)                   |
| Recibir las cotizaciones por correo        | `js/config.js` → `FORM_ENDPOINT` (ej. Formspree)             |
| Usar un icono nuevo                        | `js/modules/icons.js` y `<i data-icon="nombre"></i>`          |

## Cómo funcionan los idiomas

- En el HTML, cada texto traducible tiene un atributo: `data-i18n="nav.home"`.
- El texto real está en `js/i18n/locales/es.js` y `en.js`, bajo la misma clave.
- Si olvidas agregar una clave en uno de los dos idiomas, **`npm test` falla** y te dice cuál falta.
- Para compartir la versión en inglés: `https://tu-sitio/?lang=en`

## Pruebas

```bash
npm test               # pruebas unitarias (no necesitan instalar nada)
npm run test:e2e       # pruebas en navegador real (primero: npx playwright install chromium)
```

## Publicar

Sube el repositorio a GitHub, ve a **Settings → Pages → Source: GitHub Actions**. Cada `push` a `main` corre las pruebas y, si pasan, publica el sitio.

## ⚠️ Antes de usarlo con clientes reales

Los proyectos y testimonios son **contenido de ejemplo**. Reemplázalos por trabajos y opiniones reales (con permiso del cliente).
