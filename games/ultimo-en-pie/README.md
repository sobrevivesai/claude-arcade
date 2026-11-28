# Último en Pie

Battle royale para ClaudeArcade (1 a 8 jugadores, completa con bots).

- **Sala de espera**: una islita aparte con armas para practicar. El host abre la configuración (P) y elige bots, tamaño de la isla, velocidad de la zona, cantidad de botín y puntería de los bots. Cada uno tiene sus opciones (sensibilidad, campo de visión, gráficos, volumen, 1ª/3ª persona).
- **Avión y paracaídas**: F para saltar, W mirando abajo para caer más rápido, F abre el paracaídas (se abre solo cerca del piso).
- **Inventario** (Tab): cerca / mochila / equipo. Arrastrar y soltar, clic derecho para la acción rápida, Shift para mover la mitad. Mochila con capacidad por peso (chaleco y mochila suman), casco y chaleco con durabilidad, dos armas principales + pistola + cuerpo a cuerpo + arrojables, accesorios (miras 1x/2x/4x/8x, cargador ampliado, silenciador, compensador, empuñadura).
- **Zona** que se achica por fases, con daño que sube en cada fase.
- **Bots** que saltan, buscan botín, van a la zona y pelean (los simula el host).

Todo el arte (modelos con cajitas, mapa procedural, íconos) y los sonidos (sintetizados con WebAudio) se generan en el juego. Usa three.js (MIT), empaquetado en `game.js`.

Código: `src/` · compilar con `esbuild src/main.js --bundle --minify --format=esm --outfile=game.js`.
