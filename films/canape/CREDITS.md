# Crédits

- **Voix :** tk78, voix clonée du compte ElevenLabs de l'auteur du film (Eleven v4).
- **Musique :** « Tender Evening Glow », générée avec Envato, remontée par `scripts/score.py`.
- **Bruitages (Freesound, licence CC0) :** 501015 Crinkem · 506665 Rudmer_Rotteveel · 472373 JoseAgudelo · 320144 OwlStorm · 728541 trinitrotoluenedev · 872227 KoimeMatsuchiya · 173562 Bratok999 · 565501 NinjaSharkStudios · 551921 Joao_Janz · 211203 Diboz · 323714 Reitanna · 550313 visionear · 391946 ssierra1202
- **Police (texte autour de la tête) :** Inter (SIL OFL).
- **Image :** entièrement générée par le code de `src/films/main`.

Refaire le film : `node scripts/render.mjs <dossier>`, assembler les segments dans `public/picture.mp4`, `python scripts/score.py`, `python scripts/mix.py public/audio/music.wav public/audio/mix.wav 0 -24`, puis `node scripts/frames.mjs final`.
