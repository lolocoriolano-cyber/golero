-- Los pedidos de recuperación del 9/12/2026 fallaron por la configuración del correo y ninguno llegó; se borran para que no cuenten en el tope por hora.
DELETE FROM `password_resets`;
