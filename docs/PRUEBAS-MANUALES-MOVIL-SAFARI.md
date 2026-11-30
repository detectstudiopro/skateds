# SkateDS — pruebas manuales pendientes

> **Ninguna de estas pruebas se ha ejecutado.** Lo automatizado cubre la lógica;
> esto depende de dos equipos, de un móvil de verdad y de oídos.
> Relléñese a mano: fecha, quién lo hizo y qué pasó. Si algo falla, se copia
> tal cual el mensaje en pantalla.

**Cómo se marca:** al lado de cada paso, `OK` / `FALLA`. Un `FALLA` no se
arregla a medias: se anota, se deja de probar esa sección y se avisa.

---

## 0. Preparar el escenario (una vez, en el equipo A)

1. Abrir la app e iniciar sesión con una cuenta **Free** o **Pro**.
2. Pestaña **📁 Proyecto** → botón **Nuevo proyecto** → en «Nombre del
   proyecto» escribir `Prueba recuperación` → **Guardar**.
   - Esperado: no aparece ningún error en el recuadro de aviso.
3. Pestaña **🎧 Música**, recuadro «A — Aportar música»: elegir un fichero
   MP3 o WAV de 1–3 minutos.
   - Esperado: el nombre del tema aparece en la lista de debajo.
4. Volver a **📁 Proyecto** → **Guardar**.
   - Esperado: mensaje «Proyecto guardado.»

---

## 1. Recuperar el proyecto con audio en otro equipo  ← la prueba importante

Se necesita un segundo equipo (otro ordenador, o el mismo con otro navegador)
y la **misma cuenta** en ambos.

**En el equipo A:**

5. **📁 Proyecto** → **Guardar copia en el servidor**.
   - **Primera vez:** aparece el aviso «Enviar una copia de este proyecto al
     servidor» con el texto *«El proyecto seguirá guardándose en este equipo;
     esto es solo una copia más, en tu servidor. **El audio viaja con la
     copia**: al traerla a otro equipo se descarga también el sonido de cada
     tema (máximo 64 MB por tema). Puedes borrar la copia cuando quieras.»*
     y dos botones: **Sí, guardar la copia** / **No, solo en este equipo**.
     - Si se pulsa **No**: mensaje «Entendido: el proyecto se queda solo en
       este equipo. Puedes volver a pedirlo cuando quieras.» y no se sube
       nada. Volver a pulsar **Guardar copia en el servidor** para seguir.
     - Si se pulsa **Sí**, continuar abajo.
   - Aparecen en sucesión, en el mismo recuadro:
     1. «Guardando la copia en el servidor…»
     2. «Copia del proyecto guardada. Guardando el audio en el servidor…»
     3. «Copia del proyecto y de 1 audio(s) guardada en el servidor.»
   - Marcar `OK` sólo si aparece el paso 3.

**En el equipo B (otro equipo / otro navegador):**

6. Abrir la misma dirección de la app e iniciar sesión con la **misma cuenta**.
7. **📁 Proyecto**: el proyecto `Prueba recuperación` aparece en la lista con
   la línea *«copia en el servidor del …»* y el botón **Traer del servidor**.
8. Pulsar **Traer del servidor**. Aparece:
   *«Se va a sustituir el contenido de «Prueba recuperación» con la copia del
   servidor (guardada el …). El audio asociado al proyecto, si existe en el
   servidor, se descargará a este equipo.»* con botones **Sí, traerla** /
   **Cancelar**. Pulsar **Sí, traerla**.
   - Aparecen en sucesión:
     1. «Copia del proyecto traída. Buscando el audio en el servidor…»
     2. «Copia traída con 1 audio(s), lista para escuchar y editar.»
   - Marcar `OK` sólo si aparece el paso 2.
9. Pestaña **🎧 Música**: el tema está en la lista con su nombre.
10. Pulsar reproducir.
    - **Correcto si suena en el equipo B** sin haber copiado ningún fichero a
      mano y sin haberlo vuelto a importar. Éste es el resultado que se busca.

---

## 2. Proyecto traido sin audio  (opcional)

Para ver el aviso de «sin audio». Hace falta un proyecto cuyo tema ya no tenga
audio en el equipo (por ejemplo, tras borrar los datos del navegador).

11. Repetir el paso 7 y 8 con ese proyecto.
    - Esperado: «Copia traída. Este proyecto no tenía audio guardado en el
      servidor.» — y no un error.

---

## 3. Fallo de red

Para comprobar que un corte no arrastra nada.

12. En el equipo A, poner la conexión en modo avión (o desconectar el wifi) y
    pulsar **Guardar copia en el servidor**.
    - Esperado: «No se pudo contactar con el servidor. El proyecto sigue
      guardado en este equipo, que es donde se ha creado.»
13. Comprobar que el proyecto sigue abierto y que **🎧 Música** sigue
    reproduciendo el tema.
    - Esperado: nada se ha borrado ni sustituido en este equipo.
14. Restablecer la conexión y volver a pulsar **Guardar copia en el servidor**.
    - Esperado: ahora sí termina con «Copia del proyecto y de 1 audio(s)
      guardada en el servidor.»

---

## 4. Borrar la copia del servidor

15. En la lista de proyectos, pulsar **Borrar copia** y confirmar con
    **¿Seguro? Sí, borrarla**.
    - Esperado: «Copia borrada del servidor. El proyecto sigue en este equipo.»
16. Comprobar que el proyecto sigue en la lista de este equipo y que su audio
    sigue sonando.
17. *(Quien tenga acceso al servidor)*: en la carpeta de audio del servidor,
    el fichero de ese proyecto ya no está. Esto ya está cubierto por las
    pruebas automáticas; aquí sólo se comprueba si es fácil.

---

## 5. iPhone / Safari / instalada como app

Con el iPhone de verdad, no con la simulación de escritorio.

18. Abrir la app en Safari.
    - [ ] Ninguna pestaña produce desplazamiento horizontal.
    - [ ] Los botones se tocan sin dar zoom (objetivos ≥ 44 px).
    - [ ] Al escribir en un campo, el teclado no lo tapa; al cerrarlo, la
          vista vuelve a su sitio.
    - [ ] Los textos largos se truncan o envuelven; nada se sale de pantalla.
    - [ ] Los diálogos se cierran con un gesto y no dejan la app bloqueada.
19. Repetir los pasos 5 a 10 **en el iPhone** (guardar copia allí y traerla
    desde el ordenador). Esperado: igual que en la sección 1.
20. Añadir a pantalla de inicio y abrir desde el icono.
    - [ ] Arranca como app, con la misma versión (Visible en la cabecera:
          «Versión»).
    - [ ] Tras cambiar de app y volver, el proyecto sigue abierto y suena.
    - [ ] Con el iPhone bloqueado y después de un rato, al volver la sesión
          sigue viva o pide volver a entrar; en ningún caso se pierde el
          proyecto.

---

## 6. Calidad de audio (sólo oídos)

21. Separar dos voces o dos instrumentos: ¿se distingue quién canta qué?
    - Anotar con detalle: era esperable, más o menos, o inutilizable.
22. Reproducir un tema de 5 minutos o más y dejarlo sonar entero.
    - [ ] Sin cortes, sin saltos y sin desincronizar el cabezal.
23. Cortar y pegar en el editor musical con el audio cargado, y reproducir lo
    resultante.
    - [ ] Suena donde se cortó y donde se pegó.

---

## Registro

| Fecha | Sección | Quién | Resultado | Notas |
|---|---|---|---|---|
|  |  |  |  |  |

---

## Lo que SÍ está comprobado por pruebas automáticas

No hace falta repetirlo a mano salvo que se desconfíe:

- Una cuenta no ve ni borra el audio de otra, ni siquiera con el mismo id de
  proyecto.
- SHA-256 obligatorio: un audio llegado incompleto o alterado se rechaza.
- La firma del binario guardado se vuelve a comprobar antes de servirlo.
- Un audio del mismo tamaño se sustituye si estaba corrupto, y no se toca si
  estaba íntegro.
- Un fallo de red se informa y no borra ni sustituye archivos locales.
- Borrar una copia del servidor borra también su audio.
