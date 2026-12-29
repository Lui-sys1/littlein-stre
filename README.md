# LITTLEFIN STREAM

Tienda estática HTML/CSS/JavaScript construida con Vite. El checkout local se
integra con Firebase Callable Functions; la página `/admin` usa Firebase
Authentication y operaciones administrativas validadas en servidor.

## Desarrollo local

```powershell
npm ci
npm run dev
npm run test:rules
npm run test:functions
npm run build
```

Consulta [FIREBASE_SETUP.md](./FIREBASE_SETUP.md) para emuladores, variables
públicas de Firebase, configuración de Render y bloqueos pendientes. El backend
está en `functions/`; sus credenciales y secretos nunca pertenecen al frontend.
No se han desplegado Functions ni cambios de Render o DNS como parte de esta
implementación.