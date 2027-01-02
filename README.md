# Mi biblioteca · versión 11.37

Tu biblioteca personal: obras, ediciones, ejemplares, lecturas, diario, estadísticas y colecciones.
Gratis, sin anuncios y sin cuentas obligatorias.

## 1. Antes de nada: rescata tus libros de la versión 0.5
1. Abre la app **antigua** en Brave → Perfil → **Exportar copia de seguridad (JSON)**.
2. En la app **nueva** (ya publicada) → Perfil → **Importar copia** y elige ese archivo.

## 2. Publicarla con GitHub Pages (unos 10 minutos)
1. Descomprime el ZIP.
2. Crea una cuenta en https://github.com si no la tienes.
3. Arriba a la derecha: **+** → **New repository**. Nombre: `mi-biblioteca`. Márcalo **Public** y pulsa **Create repository**.
4. Pulsa **uploading an existing file**, arrastra **todos los archivos** de la carpeta (no la carpeta) y pulsa **Commit changes**.
5. **Settings** → **Pages** → en *Branch* elige `main` y `/ (root)` → **Save**.
6. Espera un par de minutos. Tu app estará en `https://TU-USUARIO.github.io/mi-biblioteca/`.

"Public" significa que cualquiera puede ver el **código** y abrir la app vacía.
Tus libros **no** están en GitHub: se guardan en tu dispositivo (y en tu Supabase si lo activas).

## 3. Instalarla
- **Ordenador (Brave):** abre la dirección y pulsa el icono de instalar de la barra, o menú → *Instalar Mi biblioteca*.
- **Android:** menú del navegador → *Instalar aplicación* / *Añadir a pantalla de inicio*.
- **iPhone:** en Safari, Compartir → *Añadir a pantalla de inicio*.

## 4. Sincronizar móvil y ordenador (opcional, plan gratuito de Supabase)
1. Crea una cuenta en https://supabase.com y un proyecto nuevo (plan **Free**, sin tarjeta).
2. **SQL Editor** → pega el contenido de `supabase.sql` → **Run**.
3. **Authentication** → **Users** → **Add user** → *Create new user*: tu email y una contraseña, con *Auto Confirm User* marcado.
4. **Authentication** → ajustes de inicio de sesión → desactiva **Allow new users to sign up** (así nadie más puede registrarse).
5. Copia la **Project URL** y la clave **publishable** (o *anon*) desde los ajustes de API. **Nunca** uses la clave *secret* / *service_role*.
6. En la app → **Perfil** → *Sincronización*: pega los datos y conecta. Repite este paso en cada dispositivo.

Si pasas alrededor de una semana sin usarla, Supabase puede pausar el proyecto gratuito. Entra en su web y reactívalo;
mientras tanto la app sigue funcionando con los datos del dispositivo.

## 5. Clave de Google Books (opcional, gratis)
Mejora la búsqueda, sobre todo de ediciones en español.
En https://console.cloud.google.com crea un proyecto, activa **Books API**, crea una **clave de API**
y pégala en Perfil. No actives la facturación.

## 6. Copia de seguridad en Google Drive (opcional, gratis)
Se hace una sola vez, en https://console.cloud.google.com (puedes usar el mismo proyecto de la clave de Google Books). No actives la facturación.
1. Busca **Google Drive API** y pulsa **Habilitar**.
2. Abre **Google Auth Platform** (antes «Pantalla de consentimiento»): nombre `Mi biblioteca`, tu correo, público **Externo**. En **Público**, añade tu correo como **usuario de prueba**.
3. **Clientes** → **Crear cliente** → tipo **Aplicación web**. En **Orígenes de JavaScript autorizados** añade `https://TU-USUARIO.github.io` (solo eso, sin `/mi-biblioteca`).
4. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`) y pégalo en la app: Perfil → Ajustes → Copia en Google Drive. No necesitas el «secreto de cliente»: no lo copies en ningún sitio.
5. Pulsa **Guardar en Drive**. Si Google avisa de que la app no está verificada, es tu propia app: continúa.

La app solo puede ver los archivos que ella misma crea. Guarda las 5 últimas copias y avisa cada 2 semanas.
Para recuperar una copia: descárgala de Drive y usa **Importar copia**.

## Si el buscador no encuentra un libro
Consulta Google Books, Open Library y Apple Books, y debajo del botón indica cuántos resultados dio cada uno.
Google Books necesita tu clave gratuita (apartado 5). Las novedades muy recientes y algunas autoediciones pueden no estar:
rellena título y autor y pega o sube la portada.

## Actualizar la app
Sube los archivos nuevos al mismo repositorio (*Add file → Upload files*). Tus datos no se tocan.

El escáner de códigos usa la biblioteca ZXing (licencia Apache 2.0, ver `ZXING-LICENSE.txt`).
