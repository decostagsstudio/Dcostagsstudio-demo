# Importar productos desde Excel

En **Administración → Productos** hay tres botones:

- **Plantilla Excel**: descarga `decosta-gs-plantilla-productos.xlsx`, con la hoja *Productos* vacía y una hoja *Instrucciones* que explica cada columna.
- **Exportar Excel**: descarga el catálogo actual con las mismas columnas. Es la forma más cómoda de hacer cambios en bloque: exportar, editar y volver a importar.
- **Importar Excel**: acepta `.xlsx` y CSV (con coma, punto y coma o tabulador; UTF-8 o Windows-1252).

Al importar no se guarda nada hasta confirmar. Antes se ve una vista previa con los productos nuevos, los que cambian, los que no cambian y los errores de cada fila. Las filas con errores no se importan.

## Columnas

| Columna | Qué poner |
| --- | --- |
| Referencia | Código único. Sirve para actualizar el producto en importaciones posteriores. |
| Nombre | Obligatorio en productos nuevos. |
| Categoría | Mujer, Hombre, Carteras o Bolsos (también vale women/men/wallets/bags). |
| Precio / Precio oferta | En euros: `59,90`, `59.90` o `1.234,50`. La oferta no puede ser mayor que el precio. |
| Tallas y unidades | `S:3 \| M:5 \| L:0`. También vale `S 3, M 5`. Para bolsos: `Única:4`. |
| Color, Material, Corte, Etiqueta, Cuidados, Disponibilidad, Descripción | Opcionales. |
| Visible en tienda / Destacado | Sí o No. |
| Imagen principal / Más imágenes | Enlaces `https://…`, varios separados por `\|`. Sin foto se muestra una foto de muestra de la categoría. |
| ID | Interno. No se cambia; vacío en productos nuevos. |

Los nombres de columna no distinguen mayúsculas ni tildes, y se aceptan los nombres en inglés del CSV antiguo (`id`, `reference`, `price`, `sizeStock`, `image_url`…).

## Actualizar y reemplazar

- **Añadir y actualizar** (por defecto): las filas cuya Referencia o ID ya existe actualizan ese producto; el resto se añade. Los productos que no están en el archivo no se tocan.
- Solo se cambian las columnas que tiene el archivo. Por ejemplo, un Excel con solo *Referencia* y *Precio* actualiza precios sin tocar nada más.
- **Reemplazar todo el catálogo**: borra los productos que no estén en el archivo. Pide confirmación.

## Pedidos de proveedor (Bestseller)

El *Order history* del portal de Bestseller (Pieces, Only & Sons, Vila, Object…) se puede subir tal cual. Se detecta por sus columnas (`Style number`, `Size`, `RRP`, `Quantity`) y se convierte así:

- Una prenda por modelo y color. La referencia es `Style number-Colour Number`.
- Nombre en español, formado por la subcategoría y el modelo (por ejemplo, *Chaqueta vaquera Elma*).
- Precio: el PVP recomendado (`RRP`).
- Tallas: las unidades pedidas de cada talla, sumando las líneas repetidas. En vaqueros la talla incluye el largo (`30/32`).
- Material, cuidados, color, corte y marca (en Etiqueta) salen del archivo.
- Se excluyen las líneas de Marketing (perchas, bolsas, expositores).
- Las prendas nuevas se guardan ocultas en la tienda, porque el archivo no trae fotos, salvo que se marque «Mostrar ya en la tienda» en la vista previa.

## Validar un CSV fuera del panel

`node scripts/validate-product-import.mjs archivo.csv` valida un CSV con las columnas en inglés. Ya no es necesario, porque la vista previa del panel hace la misma comprobación.
