# Image des voix FR — hub Entité v0.9.5

5 décembre 2026 (America/Toronto). Image LittleFS déjà construite. **Rien n’a été flashé.**

- Fichier : `firmware/voice-image/voix-littlefs.bin`  
  (chemin complet sur la box : `/workspace/apps/entite-mallette-v09-fw/firmware/voice-image/voix-littlefs.bin`)
- 119 répliques FR, copie octet pour octet depuis `audio-fr/v/` (liste `7d7634b`)
- Taille : 13 500 416 octets (0xCE0000, 12,88 Mio)
- sha256 : `15c9cf37f35dc88a0969568b764308b2e596f3ca03108918548a4bde6105a3e0`
- Place libre (estimée) : environ 7,64 Mio
- Contrôle `tools/check_voice_fs.sh` : **PASS** (119/119 identiques dans l’image)

Cette image va seulement dans le **hub** (ESP32-S3), à l’adresse **0x310000**. Ce n’est pas pour le 2e S3 ni les CYD.

## Avant de flasher (toi-même, pas un bot)

1. Interrupteur de la valise **OFF**. Le 5 V du boîtier doit être coupé (USB seul).
2. Brancher **uniquement le hub** en USB. Fermer le moniteur série.
3. Copier le fichier `.bin` sur l’ordinateur qui a le câble, si tu n’es pas sur la box.
4. Vérifier le port (il peut changer) :

```bash
ls /dev/ttyACM* /dev/ttyUSB*
```

## Commande (une seule, à adapter si le port n’est pas ttyACM0)

Ne pas lancer `sudo`. Ne pas ajouter `--erase-all`.

```bash
~/.arduino15/packages/esp32/tools/esptool_py/5.3.1/esptool --chip esp32s3 -p /dev/ttyACM0 -b 460800 write-flash 0x310000 /workspace/apps/entite-mallette-v09-fw/firmware/voice-image/voix-littlefs.bin
```

Si tu as copié le `.bin` ailleurs, remplace seulement le chemin du fichier. Après un nouveau flash de l’appli du hub, il faudra probablement renvoyer cette image.

## Pas encore testé sur la carte

Montage LittleFS sur le vrai hub, lecture I2S des mp3, volume (`AUDIO_GAIN` 0,6), souffle, gauche/droite, et l’écoute complète des 119 répliques. Le contrôle ci-dessus est seulement sur l’image, pas sur le matériel.
