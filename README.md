# iFruit Companion 0.9.4

Connect Home Assistant to the in-game iFruit phone on Windows with VODKA. This is an independent community project. The integration runs in Home Assistant and the Windows app talks to the [iFruit Store host](https://github.com/ScymicX/iFruit-Store/releases/tag/v0.2.1) over localhost. Use the offline iFruit-Demo.html to try the editor with sample devices.

## Install the Home Assistant editor

1. In HACS open the menu, select **Custom repositories**, enter `https://github.com/ScymicX/iFruit-Companion`, select **Integration** and add it.
2. Find **iFruit Companion** in HACS, download it and restart Home Assistant. For manual installation instead, copy only `custom_components/ifruit_companion` into `/config/custom_components/`.
3. Open **Settings → Devices & services → Add integration**. Select **iFruit Companion**, confirm and refresh the browser. Open the sidebar editor as an administrator. Keep the existing entry when upgrading.
4. Choose the lights for the starter rows or remove unused rows. Save your layout. Preview clicks simulate changes locally.

## Install the Windows app

Close VODKA. For independent layouts, install [ifruit_store.dll v0.2.1 (preview)](https://github.com/ScymicX/iFruit-Store/releases/download/v0.2.1/ifruit_store.dll) in `mods/` if your host is older. Existing Windows Companion 0.9.3 users can keep Companion.exe and run Setup.cmd after saving. Home Assistant shows a repair until a paired Windows client reports the saved independent layout. Download [ha_companion.zip](https://github.com/ScymicX/iFruit-Companion/releases/download/v0.9.3/ha_companion.zip) from this project's release. Extract its contents into the folder shown below. Avoid a second nested ha_companion folder.

~~~text
VODKA/
  vodka.exe
  mods/
    ifruit_store.dll
    ifruit/
      apps/
        ha_companion/
          Setup.cmd       ← open this file
          Companion.exe
          manifest.json
          layout.json
~~~

If you use IFRUIT_DATA_DIR, put ha_companion under its apps folder. HACS updates the editor only. Update the Windows files separately.

**First connection** — In the editor, expand **Pair Windows client**, check your Home Assistant base URL and select **Generate pairing string**. Open **Setup.cmd** next to Companion.exe, paste the string and press Enter. Hide the string and clear your clipboard. Start VODKA, choose **Install** in iFruit Store and open **Home Assistant**.

**Already paired** — Keep the integration entry. Close VODKA, update the app files, run the same Setup.cmd and press Enter to reuse your pairing. Repeat after changing row types, order, appearance or page count. Labels, entity selections and dimmer steps sync automatically. The editor retains your configuration. An old Setup.cmd beside vodka.exe is no longer needed.

## Design your phone

- **Status** shows the state of a selected entity. For a phone choose its Battery state sensor or Is charging binary sensor. Enable the sensor in the mobile app if missing. Use **Percentage** separately for battery level.
- **Thermostat** adjusts a single climate target within the device limits. It uses the reported increment or defaults to 0.5 °C or 1 °F. The v0.2.0 host shows left and right arrows. The v0.2.1 preview uses minus and plus. Use **Sensor** for measured temperature. Dual setpoints are unsupported.
- **Divider** separates sections. Leave the default name for a plain line. The native phone uses a text row for the line.
- **Switch**, **State pill** and **Toggle with value** show a predicted state on press, then reconcile with Home Assistant. A failed request restores the last confirmed state. Wait for confirmation before pressing again. An offline device is not controllable.
- **2–4 columns** group actions. Assign each numbered column a scene, script, button, toggle or page direction. Columns display static labels. Use **Appearance** to customize colors, spacing and individual buttons.
- **New page** starts empty. **Duplicate** copies the current page. Add at least one row before saving. Rows and button styles are independent. Pages without a Next page control automatically reserve one action for navigation. Independent pages require the v0.2.1 preview DLL or later and a fresh Setup.cmd sync. Limits are 16 pages, 16 fields and 12 actions per page. Use Up and Down for rows, Left and Right for controls, A to confirm and B to exit.

## Privacy and troubleshooting

Use a trusted HTTPS base URL without a path. Private-network HTTP sends the key in clear text. Only confirm HTTP on a network you trust. Never share the pairing string. Generating a new key revokes the previous one. Home Assistant stores a hash and Windows protects the key using DPAPI in %LOCALAPPDATA%/iFruitCompanion/link.bin. The custom endpoint /api/ifruit_companion/v1 uses X-iFruit-Key and may be exposed by your reverse proxy. Restrict access to your LAN or VPN. Only assign actions that are safe to trigger accidentally.

For a missing sidebar panel, check administrator access and refresh after restarting Home Assistant. For a missing tile, check the folder tree, available slots and Store installation. If the key is rejected, generate a new pairing string. To disconnect, choose Revoke access. Do not include private configuration or tokens in [issue reports](https://github.com/ScymicX/iFruit-Companion/issues).

## Contribute

Pull requests with focused improvements and tests are welcome. Use Python 3.10+ for the model tests and Go 1.25.5+ for the Windows client. Run `python -B Source/modeltest.py` from the repository root and `go test ./...` in Source/client. Build there on Windows x64 with `go build -trimpath -ldflags="-s -w" -o Companion.exe .`. Copy the executable beside the Windows app manifest and Setup.cmd. Never commit binaries, personalized layouts, logs or credentials. The optional Source/testha.py test requires Home Assistant Core with the repository root on PYTHONPATH.

## License

Licensed under GPL-3.0-or-later. See [LICENSE](LICENSE).
