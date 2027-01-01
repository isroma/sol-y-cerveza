# Ad kit

Everything needed to make another clay stop-motion ad for Sol y Cerveza: the characters, the set, the app's screens, the captions, the voice and the score. It made the Paco ad (45 s, 9:16, Spanish) and can make the next one.

Only the recipe is here. Videos, frames, voice takes, Apple's samples and font outlines stay out of this public repo; the scripts make or copy them again into `ads/out/`, which Git ignores.

## What is in it

| Path                                         | What it does                                                                                                        | Reuse it for                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `scene/scene.py`                             | The cañas (`A` is Paco, the one in sunglasses), Plaza Alta, tables, phones, bill, sun on its wire and logo card     | Any new scene, stills for social posts            |
| `scene/paco.py`                              | The Paco film: one function per shot, then the end card (`endcard_shot`)                                            | A starting point; copy it for a new film          |
| `scene/textures.py`, `scene/wordmark.swift`  | The painted facades, the bill and the wordmark's letters                                                            | Changing what the bill says                       |
| `app/`                                       | Films the real app: the hour moving (`slider.mjs`), "Sugerir un cambio" (`form.mjs`), the status bar (`screens.py`) | New screens when the app changes                  |
| `captions/paco.py`                           | The one timing list: where each line is in the narration, when it plays and its captions                            | Retiming a film                                   |
| `captions/captions.mjs`, `composite.py`      | Draw the captions as cut paper and lay them on the frames                                                           | As they are                                       |
| `voice/take.py`, `narrator.json`, `paco.txt` | The same narrator reading a new script                                                                              | New lines                                         |
| `voice/pick.py`, `listen.swift`, `join.py`   | Compare takes (words heard, pauses, whether the end falls) and join the best ones                                   | Choosing takes without listening to all of them   |
| `audio/samples.sh`, `slice.py`, `paco.py`    | Copy the samples, find each hit, and play the score, effects and voice                                              | Instruments and effects; the score fits this film |
| `export.sh`                                  | Captions, final sound level and the two video files                                                                 | As it is                                          |

## Setup

A Mac with Apple silicon, [Blender](https://www.blender.org/) 5.3, `ffmpeg`, Google Chrome, the Montserrat font (set `FONTS` if it is not in `/Library/Fonts`), and GarageBand and Logic Pro with their sound libraries for the score.

```bash
(cd web && npm ci)
mkdir -p ads/out && cd ads/out
python3 -m venv .venv && source .venv/bin/activate && pip install -r ../requirements.txt
swift ../scene/wordmark.swift > wordmark.json
python ../scene/textures.py
bash ../audio/samples.sh
swiftc -parse-as-library -O ../voice/listen.swift -o listen
```

The first take downloads the voice model (Qwen3-TTS, Apache 2.0, from Hugging Face).

## Making a film

Run everything from `ads/out`, with the virtual environment active.

1. **Script.** One sentence per line, like `voice/paco.txt`.
2. **Voice.** Make several takes, transcribe them, compare them and join the best:

   ```bash
   mkdir -p voice
   python ../voice/take.py ../voice/paco.txt voice/t 0 7
   for t in voice/t?.wav; do ./listen "$t" > "${t%.wav}.txt"; done
   python ../voice/pick.py ../voice/paco.txt voice/t{0..7}
   python ../voice/join.py picks.json voice/narration.wav
   ```

   `picks.json` is a list of `[take, from, to]`, for example `[["voice/t0.wav", 7.06, 9.42]]`.

3. **Captions.** Put the times `join.py` prints into the film's captions file, then:

   ```bash
   python ../captions/paco.py && node ../captions/captions.mjs
   ```

4. **App screens.** With the web dev server on port 5173 (`npm run dev`; copy `trees.json`, `buildings.json` and `bridge-mesh.json` from the `height-tiles` branch into `web/public/data/` to get the 3D trees and measured buildings):

   ```bash
   node ../app/slider.mjs && node ../app/form.mjs && python ../app/screens.py
   ```

5. **Picture.** Try a few frames small, then render them all. Two Blenders at once, on different frames, is the fastest safe way on one Mac.

   ```bash
   B="/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P ../scene/paco.py --"
   ${=B} test 34 12 0 120 258
   ${=B} frames 100 48 0:272 & ${=B} frames 100 48 272:544 & wait
   ```

   `${=B}` is zsh. A frame takes about 3 to 7 seconds. Frames already in `frames/` are kept, so delete the ones you want again.

6. **Sound and export.**

   ```bash
   python ../audio/paco.py && bash ../export.sh paco
   ```

The narration of the Paco film was joined from takes of several drafts, so `captions/paco.py` only fits the owner's own `narration.wav`. A new joined narration needs its times filled in.

## What we learned

**Story**

- Sell one thing. Paco sells "see where the sun will be at five"; everything else is a joke around it.
- Start with something everyone has lived ("En todos los grupos hay alguien que elige bar") and end on a joke, not on a feature list.
- The voice never describes what the screen already shows.
- A gag is one beat. The bill scene went from 7 seconds to under 4 and got better each time.
- If a feature is mentioned, say what people can do with it: "corrige el precio de la caña y avisa si ya no hay terraza".

**Spanish**

- Write as people talk in a bar in Spain. "Si a las cinco sigue dando" was rejected; "ves dónde da el sol a las cinco" works.
- Don't repeat a word family within a few lines (_sugerir, sugiere, ha sugerido_).
- No advertising clichés, and no claims the app can't back.

**Picture**

- No people: the cañas are the cast.
- A hand must touch what it moves. `grab()` in `paco.py` puts a hand on a point of the scene whatever the body is doing.
- Move things in a believable way: the phone goes to the other hand, not over their heads.
- The end card uses the real logo, colours and name ([design standards](../docs/design/README.md)).
- Real app screens, but never an invented price on a real bar: the form shows a made-up one, "El bar de siempre".
- It is set in winter, so the hours are too: in late December the sun sets at 18:15 in Badajoz.

**Voice**

- Commas make the voice stop. Use as few as the sentence allows, and give each thought its own line.
- Statements starting with "Ves…" or "Quién…" tend to come out as questions.
- A line sounds finished when its pitch falls at the end. `pick.py` shows it ("fall" clearly negative); choose those takes.
- Leave about half a second after the first line, so it lands.
- Scripts can check words, pauses and pitch, not whether it sounds good. A person has to listen.

## Approved scripts

**Paco** (45 s)

> En todos los grupos hay alguien que elige bar. / En el nuestro, Paco. / «Tranquilos, que aquí da el sol toda la tarde». / _(the sun slides away; three cañas stare at him)_ / A las cinco, Paco estaba pidiendo una manta. / Ahora lo miramos en Sol y Cerveza. / Mueves la hora y ves dónde da el sol a las cinco. / Paco sigue viniendo. / Elegir, ya no elige. / Pero opinar, opina. / En la app corrige el precio de la caña y avisa si ya no hay terraza. / También dice que hoy paga otro. / No ha colado. / Sol y Cerveza. Las terrazas de Badajoz al sol.

**¡Qué bien se está al sol!** (the earlier film; only its script is kept here)

> ¡Qué bien se está al sol! / Hasta que hay que cambiar de mesa. / ¿Quién ha elegido esta terraza? / La próxima, con Sol y Cerveza. / Te dice qué terrazas tienen sol ahora. / Y cuáles lo tendrán cuando llegues. / Y si alguien se ha chivado, a cuánto está la caña. / Chívate tú también. / ¿Y quién paga la ronda? Eso no sale en la app. / Sol y Cerveza. Las terrazas de Badajoz al sol.
