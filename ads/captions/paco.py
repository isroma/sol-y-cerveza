# The one timing list: each sentence of the narration (from, to), when it plays in the film, and its caption lines [text, colour, time in the narration when it is said].
import json

L = [
    (48.1, 50.38, 0.42, 170, [["En todos los grupos hay", "c", 48.16], ["alguien que elige bar", "y", 49.32]]),
    (9.85, 11.25, 3.12, 170, [["En el nuestro,", "c", 9.91], ["Paco", "y", 10.92]]),
    (
        11.88,
        14.53,
        5.2,
        170,
        [["«Tranquilos,", "c", 11.95], ["que aquí da el sol", "c", 13.01], ["toda la tarde»", "y", 13.80]],
    ),
    (
        15.0,
        17.5,
        12.8,
        130,
        [["A las cinco,", "c", 15.08], ["Paco estaba pidiendo", "c", 15.94], ["una manta", "k", 16.92]],
    ),
    (18.1, 19.95, 17.0, 60, [["Ahora lo miramos", "c", 18.17], ["en Sol y Cerveza", "y", 19.1]]),
    (20.24, 22.9, 20.1, 60, [["Mueves la hora y ves", "c", 20.31], ["dónde da el sol a las cinco", "y", 21.6]]),
    (23.36, 24.5, 24.0, 170, [["Paco sigue viniendo", "c", 23.44]]),
    (24.86, 26.42, 25.75, 170, [["Elegir,", "c", 24.93], ["ya no elige", "k", 25.76]]),
    (39.22, 40.65, 27.7, 170, [["Pero opinar,", "c", 39.29], ["opina", "y", 40.20]]),
    (50.77, 52.80, 29.45, 60, [["En la app corrige", "c", 50.83], ["el precio de la caña", "y", 51.90]]),
    (52.82, 54.16, 31.5, 60, [["y avisa si ya", "c", 52.87], ["no hay terraza", "y", 53.76]]),
    (54.58, 56.15, 33.2, 170, [["También dice", "c", 54.64], ["que hoy paga otro", "y", 55.22]]),
    (34.26, 35.0, 35.36, 170, [["No ha colado", "k", 34.33]]),
    (35.3, 36.55, 38.45, 0, []),
    (36.89, 38.5, 40.25, 0, []),
]
json.dump([[a, b, t] for a, b, t, _, _ in L], open("cut.json", "w"))
C = []
for i, (a, b, t, y, c) in enumerate(L):
    if not c:
        continue
    at = lambda w: round(w - a + t - 0.06, 3)
    z = min(t + b - a + 0.55, L[i + 1][2] - 0.12)
    z = min(z, 33.0) if t < 33 else z
    C.append([at(c[0][2]), round(z, 3), y, [[x, k, round(at(w) - at(c[0][2]), 3)] for x, k, w in c]])
# "end": when the two lines of the logo card appear
json.dump({"lines": C, "end": [40.33, 41.48]}, open("caplist.json", "w"), ensure_ascii=False)
