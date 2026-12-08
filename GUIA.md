# Registro PCI Local: guía rápida

Aplicación privada para registrar los extintores de los establecimientos que visitas. Funciona sin conexión, guarda todo en tu teléfono y no envía datos a ningún servidor.

Versión 1.1.0 · Aprada Projects LLC

**Dirección de la app:** https://apradaprojects.github.io/registro-pci-local/ (ya publicada; puedes saltar al punto 3).

Nota técnica: GitHub Pages publica la rama `gh-pages`. Al actualizar, hay que subir los cambios a `main` y a `gh-pages`.

---

## 1. Qué contiene la carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La aplicación |
| `app.js` | Pantallas, filtros, estadísticas, copias |
| `db.js` | Base de datos local (IndexedDB) |
| `styles.css` | Diseño |
| `sw.js` | Permite usarla sin Internet y avisa de las actualizaciones |
| `manifest.webmanifest` + `icons/` | Permiten instalarla como app en Android |

No hay que instalar nada más ni pagar nada.

## 2. Publicarla (una sola vez)

Android solo deja instalar una app web si se abre desde una dirección **https**. La forma gratuita más sencilla es **GitHub Pages**:

1. Entra en github.com con tu cuenta y pulsa **New repository**.
2. Nombre: `registro-pci-local`. Márcalo como **Public** (la versión gratuita de Pages lo exige). Solo se publica el código de la app: **tus registros nunca salen del teléfono**. La página está marcada para que Google no la indexe.
3. Pulsa **uploading an existing file**, arrastra **todo el contenido** de la carpeta (incluida la carpeta `icons`) y pulsa **Commit changes**.
4. Ve a **Settings → Pages**. En *Branch* elige `main` y `/ (root)` y pulsa **Save**.
5. En 1 o 2 minutos tendrás la dirección: `https://TU-USUARIO.github.io/registro-pci-local/`

Alternativa: **Netlify Drop** (app.netlify.com/drop). Arrastras la carpeta y te da una dirección https al momento. Necesitas una cuenta gratuita para que la web no caduque.

> Importante: los datos quedan ligados a **esa dirección exacta**. Usa siempre la misma. Si algún día cambias de dirección, haz una copia en la antigua e impórtala en la nueva.

## 3. Instalarla en tu Android

1. Abre la dirección https en **Google Chrome**.
2. Toca el menú **⋮** y elige **Añadir a pantalla de inicio** y después **Instalar**.
3. Aparecerá el icono **Registro PCI** junto a tus otras apps. Ábrela desde ahí: se ve a pantalla completa y funciona sin Internet.
4. La primera vez que pulses «Obtener ubicación» o «Cámara», Android te pedirá permiso. Acepta.

## 4. Uso diario

- **＋ NUEVO ESTABLECIMIENTO**: rellena solo lo que veas. Ningún campo es obligatorio y puedes completar el registro más tarde con **Editar**.
- **CANTIDAD de extintores**: en la ficha del establecimiento anota con **＋ / −** cuántos extintores tiene el local en total, aunque no tengas tiempo de detallar los modelos. Si luego detallas modelos, la app te indica cuántos faltan (p. ej. «2 de 6 detallados por modelo»). En los totales cuenta siempre la cifra mayor.
- **EQUIPO ADICIONAL**: otros sistemas de protección (BIE, rociadores, extinción automática en cocina, mantas ignífugas, detección, hidrantes…) con su cantidad y observaciones. Se añade desde la ficha con **＋ Añadir equipo adicional**. Aparece en filtros, estadísticas, CSV y copias.
- Dentro del establecimiento, **＋ Añadir extintor** registra cada modelo distinto con su cantidad. «Guardar y añadir otro» sirve para encadenar varios modelos.
- **Fotos**: «Cámara» abre la cámara y «Galería» permite elegir imágenes. Se reducen automáticamente (unos 100 a 300 KB cada una) para no llenar el teléfono. Toca una foto para verla en grande o eliminarla.
- Marca, modelo, empresa y localidad sugieren lo que ya has escrito antes, para ir más rápido y no duplicar nombres.
- **Base de datos**: búsqueda libre y filtros por localidad, empresa, marca, modelo, tipo y capacidad.
- **Estadísticas**: marcas, modelos, tipos, capacidades, empresas y localidades.
- Antes de borrar cualquier cosa la app te pide confirmación.

## 5. Copias de seguridad (muy importante)

Los datos viven solo en el teléfono. Si se pierde, se rompe o borras los datos de Chrome, solo te quedará lo que tengas en una copia.

**Hacer una copia** (recomendado: al terminar cada jornada de visitas)
1. Pestaña **Copias** y pulsa **Descargar copia de seguridad** (con «Incluir fotografías» marcado).
2. Se guarda en *Descargas* un archivo `registro-pci_copia_FECHA.json`.
3. Súbelo a Google Drive o envíatelo a tu correo. La app te avisa en Inicio si llevas más de 7 días sin copia.

**Restaurar una copia**
1. **Copias** y pulsa **Importar copia (JSON)**, luego elige el archivo.
2. Elige:
   - **Combinar con mis datos**: añade lo de la copia sin borrar lo actual. Si un registro está en ambos sitios, se queda la versión más reciente.
   - **Reemplazar todo**: borra lo que hay en el teléfono y deja exactamente la copia. Te pedirá una segunda confirmación.

**Excel**: **Copias** y pulsa **Exportar CSV para Excel**. El archivo se abre directamente en Excel en español (acentos y columnas correctos), con una fila por cada modelo de extintor y los datos del establecimiento. Es para analizar, no para restaurar: para eso usa siempre el JSON.

## 6. Actualizar la app sin perder registros

Tus registros están en la base de datos del teléfono, separados de los archivos de la app. Para actualizar:

1. Haz una copia de seguridad (por precaución).
2. Sube los archivos nuevos al mismo sitio (en GitHub: *Add file → Upload files*, sustituyendo los anteriores). **No cambies la dirección.**
3. Abre la app con Internet. Aparecerá el aviso **«Hay una nueva versión»**. Pulsa **Actualizar**.

Lo que **sí** borra los datos, y conviene evitar:
- Desinstalar la app **y además** borrar los datos del sitio en Chrome (*Ajustes → Configuración de sitios → Datos*).
- Usar otra dirección web u otro navegador: allí la base de datos estará vacía. Importa tu copia y ya está.

## 7. Privacidad

Sin registro, sin servidores, sin analítica y sin compartir datos. La app solo se conecta a Internet para descargar sus propias actualizaciones. El enlace «Ver en mapa» de las coordenadas abre Google Maps únicamente si lo tocas.
