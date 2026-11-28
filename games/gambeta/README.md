# Gambeta Pro

Fútbol 11 contra 11 con cámara de transmisión de TV, para ClaudeArcade.

- **La compu del host es la tele**: muestra el menú, la elección de lado y el partido.
- **Los que entran desde el celular** lo usan como joystick (palanca + PASE / TIRO / FILTRADO / CORRER; en defensa CAMBIAR / BARRIDA / PRESIONAR). Vibra con los goles.
- **Los que entran desde otra compu** ven el partido en su pantalla y juegan con el teclado.
- El teclado del host también es un control.
- Elegir lado: cada control se mueve a Local, al medio (no juega) o a Visitante; ▲ ▼ cambia el equipo de ese lado. Los lados sin nadie los maneja la CPU.

Equipos, jugadores y publicidades son inventados. Gráficos hechos con three.js (MIT) y sonidos sintetizados con WebAudio.

Para sumar celulares tienen que entrar a la sala **antes** de que el host abra el juego.

Código en `src/` · compilar con `esbuild src/main.js --bundle --minify --format=esm --outfile=game.js`.
