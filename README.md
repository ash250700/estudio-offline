# Leto — listo para cualquier reto

App web para estudiar con tus propios PDFs/imágenes, organizada en carpetas por
asignatura, con respuestas redactadas por un modelo de lenguaje que corre
localmente en el navegador (sin conexión, tras una descarga única).

## Fases

- [x] **Fase 1 — Esqueleto y carpetas** (ESTA ENTREGA)
  - Crear/eliminar carpetas (Laboreo, Mineralogía...)
  - Subir el documento base de cada carpeta (PDF o imagen)
  - Extracción de texto: PDF con pdf.js, imagen con Tesseract.js (OCR)
  - Todo guardado en IndexedDB (persiste en el navegador, no se pierde al
    recargar)
  - Interfaz responsive (PC y móvil)

- [x] **Fase 2 — Preguntas por imagen** (ESTA ENTREGA)
  - Escribir la pregunta a mano, o adjuntar una o varias fotos de la pregunta
  - OCR de la(s) foto(s) y texto volcado en la caja de pregunta (editable)
  - Aún no busca ni redacta respuesta — eso llega en fases 3 y 4

- [x] **Fase 3 — Búsqueda semántica** (ESTA ENTREGA)
  - Troceo automático del texto en fragmentos (por página cuando es PDF)
  - Embeddings locales con transformers.js (modelo Xenova/all-MiniLM-L6-v2,
    ~90MB, se descarga una vez y queda cacheado por el navegador)
  - Al preguntar, se muestran los 4 fragmentos más relevantes con su página
    y % de relevancia — todavía sin redactar (eso es la Fase 4)

- [x] **Fase 4 — Modelo de lenguaje local (WebLLM)** (ESTA ENTREGA)
  - Modelo Llama 3.2 3B Instruct (~2GB), descarga única
  - Redacta la respuesta en español a partir de los fragmentos recuperados
  - Los fragmentos usados quedan como fuente, en un desplegable
  - Requiere WebGPU: Chrome/Edge actualizados en PC, o Safari 18+ en
    iPhone reciente — si el navegador no lo soporta, avisa con un mensaje
    claro en vez de fallar en silencio

- [x] **Fase 5 — Empaquetado offline real** (ESTA ENTREGA)
  - Service worker que cachea la app entera (HTML/CSS/JS + librerías que
    se van usando) para que abra sin conexión tras la primera visita
  - Iconos e íconos de instalación (manifest.json completo)
  - Instrucciones de alojamiento gratuito e instalación más abajo

- [ ] **Fase 6 — Pulido final**
  - Nombre, colores, iconos (lo de menos, se hace al final)

## Extra: exportar e importar datos (mover entre dispositivos)

No hay inicio de sesión ni sincronización en la nube (a propósito: eso
rompería la privacidad "todo se queda en tu dispositivo" que es la base
de la app, y necesitaría un servidor de verdad). En su lugar:

- **⬇ Exportar todo** (barra lateral): descarga un único archivo
  `.json` con todas tus carpetas, documentos, índices de búsqueda e
  historial.
- **⬆ Importar datos**: en otro dispositivo (o el mismo), carga ese
  archivo y se añaden todas las carpetas que contenía.

Muévelo por donde quieras (cable, USB, WhatsApp, email...) — no pasa por
ningún servidor de por medio.

## Extra: gestión de carpetas

Cada carpeta tiene un menú (botón ⋮) para: renombrarla, fijarla arriba de
la lista, y ponerle un color (punto de color junto al nombre). Todo se
guarda en el store `folders` de IndexedDB (campos `name`, `pinned`,
`color`).

## Extra: historial de preguntas y respuestas

Cada pregunta que haces (y su respuesta, o los fragmentos si no hubo
modelo) se guarda por carpeta en IndexedDB (store `history`), y se ve en
una lista debajo del cuadro de preguntar — con botón de borrar cada
entrada o todo el historial de la carpeta. **Importante:** al añadir este
store, la base de datos subió de versión (v1 → v2); si al abrir una
versión ya alojada da algún problema raro de base de datos, probar a
borrar los datos del sitio en el navegador y volver a subir el documento.

## Problema abierto (pendiente de depurar)

El OCR de refuerzo para páginas de PDF con diagramas/diapositivas
(`ocrPdfPage` en `js/pdf-extract.js`) no está sacando texto todavía,
incluso con el fondo blanco añadido. El OCR normal de fotos sueltas SÍ
funciona bien (probado con una captura de pantalla). Hay que comparar
ambos caminos con calma: probablemente el canvas que genera pdf.js no se
está pasando a Tesseract de la forma correcta, o hace falta convertirlo a
imagen (`canvas.toDataURL()`) en vez de pasar el elemento canvas directo.
Retomar antes de dar la Fase 1 por cerrada del todo.

## Modelo local: fallback automático

La app intenta primero el modelo intermedio (3B, mejor calidad). Si el
dispositivo no tiene memoria de vídeo suficiente, cae automáticamente al
modelo ligero (1B) sin que tengas que hacer nada — debajo de la respuesta
se indica cuál de los dos ha contestado. Una vez descubre cuál funciona en
un dispositivo, lo recuerda (localStorage) para no repetir el intento
fallido cada vez.

Si el dispositivo directamente **no tiene ninguna GPU compatible con
WebGPU** (error "Unable to find a compatible GPU"), ningún modelo va a
poder cargar ahí, sea cual sea su tamaño — es un límite de hardware, no
de la app. En ese caso, la app cae automáticamente a enseñar los
fragmentos más relevantes en crudo (como en la Fase 3), para que siga
siendo útil aunque no pueda redactar. Comprobar `chrome://gpu` en ese
dispositivo para confirmar si WebGPU está acelerado por hardware o
desactivado.

## Alojarlo gratis en internet (GitHub Pages)

Necesario para poder instalarlo como app de verdad (abrir un archivo local
con doble clic no permite instalar ni el service worker funciona igual de
bien). Pasos, sin usar la terminal:

1. Crea una cuenta gratis en [github.com](https://github.com) si no tienes
2. Crea un repositorio nuevo (botón verde "New"), ponle un nombre (ej.
   `estudio-offline`), y márcalo como **público**
3. Dentro del repositorio, pulsa "Add file" → "Upload files", y arrastra
   TODOS los archivos y carpetas de esta carpeta `estudio-offline`
   (incluyendo `css/`, `js/`, `manifest.json`, `sw.js`, los iconos...)
4. Confirma la subida ("Commit changes")
5. Ve a la pestaña **Settings** del repositorio → **Pages** (menú lateral)
6. En "Branch", selecciona `main` y la carpeta `/ (root)`, guarda
7. Espera 1-2 minutos y arriba te dará una URL tipo
   `https://tu-usuario.github.io/estudio-offline/`

Esa URL es la que abres siempre a partir de ahora — es tu app, alojada
gratis, accesible desde cualquier dispositivo con esa dirección.

## Instalar como app

**En PC (Chrome/Edge):** abre la URL de GitHub Pages, y en la barra de
direcciones aparecerá un icono de "instalar" (una pantalla con una
flecha). Púlsalo y confírmalo — quedará como una app normal, con su
propio icono, sin barra de navegador.

**En iPhone (Safari):** abre la URL, pulsa el botón de compartir (el
cuadrado con la flecha hacia arriba), baja hasta **"Añadir a pantalla de
inicio"**, confirma. Quedará como un icono más, y al abrirla no se verá
la barra de Safari.

**En Android (Chrome):** abre la URL, menú de tres puntos → **"Añadir a
pantalla de inicio"** o **"Instalar aplicación"** (según la versión).

Una vez instalada y abierta al menos una vez con conexión (para que el
service worker termine de cachear todo, y descargues el modelo si aún no
lo habías hecho), debería abrir y funcionar sin internet las siguientes
veces.

## Cómo probar la Fase 1 ahora mismo

1. Descarga la carpeta `estudio-offline`
2. Abre `index.html` con doble clic (funciona local, sin servidor)
3. Crea una carpeta, sube un PDF o una foto, espera a que diga "listo"
4. Pulsa "ver texto extraído" para comprobar que lo ha leído bien

## Notas técnicas (para retomar si se corta la sesión)

- Guardado: IndexedDB, base de datos `estudio-offline-db`, stores
  `folders` y `documents`
- PDF: pdf.js cargado desde cdnjs (versión 3.11.174, la última que expone
  `pdfjsLib` como variable global; las versiones 4.x solo se distribuyen
  como módulo ES y rompían la carga)
- Si una página de PDF tiene poco texto real (diapositivas o diagramas
  guardados como imagen dentro del PDF), se renderiza esa página y se le
  aplica OCR de refuerzo automáticamente
- OCR: Tesseract.js cargado desde cdnjs (necesita internet la primera vez
  que se usa el OCR en una sesión; en fase 5 se cachea para que no haga falta)
- Un documento base como máximo por carpeta (se puede sustituir)
