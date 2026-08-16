# Littlefin Stream

Tienda pública estática con catálogo de respaldo y una API Node.js preparada para Render + Firebase.

## Arquitectura

- Frontend: HTML, CSS y JavaScript.
- API: `server/` (Node.js/Express), para desplegar como Render Web Service.
- Datos: Cloud Firestore (`products`, `paymentMethods`).
- Administración: Firebase Authentication; el API exige el custom claim `admin: true` para cualquier escritura.
- Imágenes nuevas: Firebase Storage mediante `POST /api/products/upload`.

## Migrar el catálogo

El respaldo canónico de 34 productos está en `server/src/data/catalog.js`. Tras configurar Firebase Admin en Render o localmente en `server/.env`, ejecute:

```bash
cd server
npm install
npm run seed
```

El script se detiene si no encuentra exactamente 34 identificadores de carrito únicos. Revise los documentos en Firestore antes de activar `LITTLEFIN_API_URL` en `js/config.js` y `admin/js/firebase-config.js`. El catálogo estático no se debe retirar hasta esa comprobación.

## Configuración manual de Firebase

1. Cree el proyecto Firebase, active Firestore, Storage y Authentication con Email/Password.
2. Publique `firestore.rules` y `storage.rules` desde Firebase CLI o la consola.
3. Cree el usuario administrador en Authentication y asígnele el custom claim `admin: true` usando un entorno seguro con Firebase Admin SDK.
4. Copie la configuración Web pública al archivo `admin/js/firebase-config.js`.
5. Configure los valores de `server/.env.example` como variables de entorno de Render. Nunca suba un `.env`.

## Render

Configure el Root Directory como `server`, Build Command `npm install`, Start Command `npm start` y las variables de `server/.env.example`. Después copie la URL pública de Render en los dos archivos de configuración del frontend.

## Recursos pendientes

No se inventaron recursos ausentes: `max.jpeg`, `paramount.jpeg`, `viki.png`, `manifest.json` y `sw.js` siguen pendientes de aportar.
