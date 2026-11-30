# Política de seguridad

## Alcance

Este repositorio contiene el código de **SkateDS**, una aplicación web
autoalojada. La seguridad de un despliegue concreto (servidor expuesto a
internet, TLS, contraseñas de los usuarios, copias de seguridad) es
responsabilidad de quien lo opera, pero los fallos del código de este
repositorio sí son responsabilidad de este proyecto.

Si encuentras una vulnerabilidad **en el código**, repórtala en privado.

## Cómo reportar

1. **GitHub → Security → Advisories → Report a vulnerability** (informe privado;
   no crees un issue público).
2. Incluye, si puedes: versión afectada, pasos para reproducirlo, y el impacto
   que crees que tiene.

No publiques issues públicos con detalles de una vulnerabilidad sin reportarla
antes en privado.

## Versiones con soporte

| Versión | Estado |
|---|---|
| 15.20.x | Con correcciones de seguridad |
| 15.19.x y anteriores | Sin soporte |

## Qué se espera de un informe

- Confirmación de recepción en un plazo de **72 horas**.
- Una valoración honesta de si es explotable y en qué condiciones, aunque la
  conclusión sea que no lo es.
- Si se corrige, el aviso público y el crédito a quien lo reportó (si lo desea).

## Notas para quien despliega

SkateDS guarda datos sensibles: contraseñas de usuarios (con hash), claves de
proveedores de IA y correo. El propio servidor cierra los permisos de esos
ficheros al arrancar (`_cerrar_permisos_datos`), pero conviene además:

- Servir detrás de un proxy con TLS y un dominio propio.
- No exponer el puerto de la aplicación directamente a internet.
- Revisar que `datos/` (o `mds_datos/`) queda fuera de cualquier copia pública
  y de los backups sin cifrar.
- Si se usan las copias cifradas, guardar la contraseña de cifrado fuera del
  servidor.