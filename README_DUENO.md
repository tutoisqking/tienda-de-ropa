# Guía rápida para el dueño de VIP Shop 📱

Tu catálogo se edita **desde el celular** con una hoja de Google Sheets. No necesitas programar ni pagar servidor.

## Las 5 cosas que vas a hacer

### 1. Agregar una prenda
Abre tu hoja en la app **Google Sheets** → baja hasta la última fila → llena una fila nueva.
- `id`: nombre corto sin espacios ni acentos, **único** (ej. `playera-negra-oversize`). Es el que forma el link de la prenda.
- `categoria`: Playeras, Camisas, Pantalones, Chamarras, Calzado o Accesorios.
- `precio`: solo el número (`399`). Si hay descuento, pon el precio nuevo en `precio` y el viejo en `precio_anterior`.
- `imagen_url`: link de la foto (ver abajo). `imagenes_extra`: más fotos separadas por `|`.
- Las prendas **nuevas van al final**: el orden "Novedades" las muestra primero.

> 📸 **Fotos:** sube la foto a Google Drive → *Compartir → Cualquiera con el enlace* → copia el enlace y pégalo en `imagen_url`. El sitio lo convierte solo.

### 2. Cambiar tallas, colores o precio
Edita la celda y listo. Separa varias opciones con coma: `S, M, L, XL` o `Negro, Blanco`.
Calzado: `25, 26, 27`. Una sola talla: `Única`.

### 3. Marcar agotado o "últimas piezas"
En la columna `estado` elige:
- `disponible` → normal.
- `pocas_piezas` → sale la etiqueta **Últimas piezas**.
- `agotado` → sale **Agotado**, la foto se atenúa y el botón cambia a *"Preguntar si vuelve a llegar"*.

### 4. Mover el orden
Cambia el número de la columna `orden` (1 sale primero). Si dos prendas tienen el mismo número, va primero la que tiene `destacado = si`. Las `destacado = si` también aparecen en la página de inicio.

### 5. Ocultar una prenda
Pon `visible = no`. Desaparece del catálogo sin borrar la fila; cuando regrese, cámbialo a `si`.

---

## Los cambios tardan unos minutos
Google actualiza la hoja publicada cada ~5 minutos. Si no ves el cambio, recarga la página del catálogo.

## Columnas de la hoja (en este orden, no cambies los nombres)
`orden`, `id`, `nombre`, `categoria`, `precio`, `precio_anterior`, `tallas`, `colores`, `estado`, `destacado`, `visible`, `imagen_url`, `imagenes_extra`, `descripcion`, `material`

## Conectar la hoja por primera vez (una sola vez, lo hace quien publica el sitio)
1. Crea una hoja de Google con esas columnas en la fila 1 (puedes copiar `public/data/productos_demo.json` como ejemplo de datos).
2. **Archivo → Compartir → Publicar en la Web →** elige la pestaña del catálogo y formato **CSV → Publicar**.
3. Copia el enlace y pégalo en `public/assets/js/catalog-source.js`, en la línea:
   ```js
   const SHEET_CSV_URL = 'AQUÍ_TU_LINK_CSV';
   ```
4. Sube el sitio. Mientras esa línea esté vacía, el sitio muestra el **catálogo demo** (datos ilustrativos).

> ⚠️ La hoja publicada es **pública**: no pongas costos, proveedores ni datos privados en ella.

## Compartir una prenda
En el catálogo abre la prenda → **Copiar link de esta prenda** → pégalo en WhatsApp o Instagram. Quien lo abra verá exactamente esa pieza.
