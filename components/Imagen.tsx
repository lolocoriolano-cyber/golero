"use client";

import { useState } from "react";

/**
 * Imagen chica (escudo, logo) que se oculta sola si no carga, en lugar de
 * mostrar el ícono de imagen rota. Deja el lugar reservado para no mover el resto.
 */
export function ImagenSegura({
  src,
  alt = "",
  size,
  className = "",
  title,
}: {
  src: string;
  alt?: string;
  size: number;
  className?: string;
  title?: string;
}) {
  const [rota, setRota] = useState(false);
  if (rota) return <span aria-hidden="true" className="inline-block shrink-0" style={{ width: size, height: size }} />;
  return (
    <img
      src={src}
      alt={alt}
      title={title}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setRota(true)}
      className={`shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
