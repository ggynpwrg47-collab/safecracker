# Safecracker

Tresor-Rätsel für 2 Personen, **nur mit Handys**: Jede Person braucht ein eigenes.

Eine Person sitzt am Schloss, die andere hat die Akte mit den Hinweisen. Nach jedem Schloss wechseln die Rollen. Die Handys sind nicht verbunden, deshalb klappt das Spiel auch im Zug, im Tunnel und im Flugzeug.

## So spielt ihr

1. Beide öffnen die Seite einmal mit Internet. Danach startet sie auch offline.
2. Eine Person wählt die Schwierigkeit und sagt den vierstelligen Code an, die andere gibt ihn ein.
3. Vergleicht den Namen des Tresors und tippt gleichzeitig auf Start.
4. Ist ein Schloss offen, nennt das Handy ein Kennwort. Die andere Person tippt es an, dann geht es bei beiden weiter.

## Technik

Nur HTML, CSS und JavaScript, ohne Build und ohne Server. Aus dem Code berechnen beide Handys denselben Tresor.

- `logic.js`: erzeugt Tresore und Lösungen. Nach Änderungen an der Erzeugung `VERSION` erhöhen.
- `app.js`, `style.css`: Anzeige
- `sw.js`: Offline-Speicher. Nach jeder Änderung die Nummer in `CACHE` erhöhen, sonst sehen Handys weiter die alte Fassung.

Lokal starten: `python3 -m http.server 8000`. Tests: `npm test`.
