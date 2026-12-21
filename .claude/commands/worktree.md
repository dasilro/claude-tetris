---
description: Crea un git worktree aislado en .trees/<nombre> y ejecuta ahí el requerimiento dado
argument-hint: <requerimiento a ejecutar en el worktree>
---

Requerimiento del usuario: $ARGUMENTS

Sigue estos pasos en orden:

1. Si `$ARGUMENTS` está vacío, pregunta al usuario qué requerimiento ejecutar y detente.
2. Deriva un nombre corto del requerimiento: kebab-case, minúsculas, sin acentos ni caracteres especiales, máximo 40 caracteres (ejemplo: "añade modo oscuro" -> `modo-oscuro`).
3. Desde la raíz del repo, comprueba que `.trees/<nombre>` no exista y que la rama `<nombre>` no exista (`git worktree list`, `git branch --list <nombre>`). Si hay colisión, añade un sufijo numérico (`-2`, `-3`...).
4. Crea el worktree: `git worktree add .trees/<nombre>`. Esto crea también la rama `<nombre>` desde el HEAD actual.
5. Si `.trees/` no está en `.gitignore`, añádelo.
6. Ejecuta el requerimiento de forma aislada e independiente del código principal: lanza un subagente (herramienta Agent, `general-purpose`) cuyo prompt incluya la ruta absoluta del worktree, el requerimiento completo y estas reglas: trabajar solo dentro de esa ruta, no tocar el árbol principal, y no hacer commit ni push salvo que el requerimiento lo pida. Si el requerimiento es pequeño, puedes hacerlo tú mismo usando únicamente rutas absolutas dentro del worktree.
7. Al terminar, informa de forma concisa: nombre del worktree, ruta absoluta, rama, resumen de cambios y cómo integrarlos (`git merge <nombre>`) o eliminarlos (`git worktree remove .trees/<nombre>`).

No modifiques archivos fuera de `.trees/<nombre>`, salvo `.gitignore` en el paso 5.
