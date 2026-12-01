# Phrasal verbs

Práctica de phrasal verbs con el formato de un test rápido: oración con hueco, cuatro opciones y, al responder, por qué va la correcta y por qué no las otras.

- El progreso se guarda en el navegador de cada dispositivo. Las preguntas ya hechas no se repiten, y las falladas quedan en "Para repasar".
- Atajos en la compu: `a`-`d` o `1`-`4` para responder, `S` para saltar, `Enter` para seguir.

## Contenido

- `data/glossary.js`: un phrasal verb por entrada, con significado, ejemplo y grupo (para usar, reemplazable o para reconocer).
- `data/questions-*.js`: las preguntas. Para sumar una tanda, crear `questions-4.js` con el mismo formato y agregarlo en `index.html`.
- `node tools/validar.js` revisa todo antes de publicar (ids únicos, opciones, entradas del glosario, notas).
