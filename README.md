# Geräte-Status Card

Eine kompakte Lovelace-Card für Home Assistant. Sie zeigt alle **Zigbee2MQTT**- und **Matter**-Geräte, die **keine Verbindung** haben oder deren **Akku schwach** ist. Das Design folgt den Home Assistant Design-Foundations: Farben, 4px-Abstände, Radius-Skala und Roboto.

## Installation über HACS

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=mo0609&repository=geraete-status-card&category=plugin)

Auf den Button klicken, dann **Herunterladen** und den Browser neu laden. Ohne Button:

1. HACS → ⋮ → **Benutzerdefinierte Repositories**
2. Die URL dieses Repositories eintragen, Typ **Dashboard**
3. „Geräte-Status Card“ herunterladen und den Browser neu laden

## Konfiguration

```yaml
type: custom:geraete-status-card
title: Geräte-Status      # optional, ohne Titel entfällt die Kopfzeile
battery_threshold: 20     # optional, Akku-Grenzwert in %
offline_hours: 25         # optional, ab wann ein stilles Gerät als offline gilt (0 = aus)
hide_when_ok: false       # optional, Karte ausblenden, wenn alles ok ist
```

## Was erkannt wird

- **Keine Verbindung:** Mindestens eine Entität des Geräts ist `unavailable`, **oder** das Gerät hat sich länger als `offline_hours` nicht gemeldet.
  - Ist in Zigbee2MQTT der Sensor **„Last seen“** aktiv, wird dieser genutzt (genaueste Methode).
  - Sonst wird bei Zigbee-Akkugeräten die letzte Aktualisierung einer Entität genommen.
  - Nach einem Neustart von Home Assistant kann es bis zu `offline_hours` dauern, bis ein totes Gerät ohne „Last seen“ wieder auftaucht.
- **Akku schwach:** Ein Akku-Sensor liegt unter dem Grenzwert, oder ein `battery_low`-Binärsensor ist an.

Damit Zigbee2MQTT offline-Geräte als `unavailable` meldet, muss in Zigbee2MQTT unter **Einstellungen → Verfügbarkeit** die Option aktiviert sein.

Ein Klick auf eine Zeile öffnet die Detailansicht des Geräts.
