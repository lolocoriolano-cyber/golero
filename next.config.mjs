// JavaScript puro a propósito: el servidor de Hostinger tiene una glibc vieja
// y no puede cargar el compilador nativo de Next, así que un next.config.ts
// hace fallar el build antes de empezar.
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
