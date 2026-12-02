# Van Command Center

A local web dashboard for Victron battery and solar gear, fed straight from Bluetooth. No Cerbo GX, no VRM account, no cloud.

## Why I built it

I live full time in a 14 t expedition truck. I wanted a live view of the battery and solar system without buying a closed Victron Cerbo box, and without sending my data to a cloud. Victron devices broadcast an "Instant Readout" over Bluetooth, so a small Python reader on a Mac plus a web UI is enough.

I designed the interface (I am a product designer) and wrote the code with AI-assisted development.

## Screenshots

Demo data, not a real installation.

![Dashboard, desktop](docs/screenshots/dashboard-desktop.png)

<img src="docs/screenshots/dashboard-mobile.png" alt="Dashboard, mobile" width="300">

![Setup wizard](docs/screenshots/setup-wizard.png)

## What it does

- Reads Victron Instant Readout devices (SmartSolar, SmartShunt / BMV, and similar) over Bluetooth with a Python reader.
- Shows battery state of charge, voltage, current, power and temperature, solar power and daily yield.
- Compares today's solar yield with the same hour on previous days.
- Estimates a solar forecast from a weather API and a sun-position model.
- First-run setup wizard that scans for devices and stores them in a local config file.
- Optional extras (heating and temperature panel, position card) that only appear when you point `REMOTE_STATE_URL` at a compatible state service. They are specific to my truck and off by default.

## Stack

- Next.js (App Router), React, TypeScript, Tailwind CSS
- Python 3 with `bleak` and `victron-ble` for the Bluetooth reader
- Open-Meteo for weather, local sun-position maths for the forecast

## How it works

1. `ble-reader/reader.py` scans for your Victron devices, decrypts their advertisements with your Instant Readout keys, and writes `ble-data.json` and a history file locally.
2. The Next.js app reads those files through API routes and renders the dashboard.
3. Keys stay on your machine in `victron-config.json`, which is gitignored.

## Run it

You need Node.js 20+, Python 3.10+ and VictronConnect (once, to copy the Instant Readout keys).

```bash
npm install
pip3 install -r ble-reader/requirements.txt
```

1. In VictronConnect: device, Settings, Product Info, Instant Readout. Copy the key, then quit VictronConnect so it does not hold Bluetooth.
2. Start the reader and leave it running: `python3 ble-reader/reader.py`
3. Start the dashboard: `npm run dev`, then open http://localhost:3000. The wizard scans for devices and writes `victron-config.json`.

You can also copy `victron-config.example.json` to `victron-config.json` and fill it in by hand, or use `.env.example` as a template.

Build for production with `npm run build && npm start`.

## Notes

- Built and tested on macOS. Linux may work for the reader through BlueZ, untested.
- Not a replacement for VictronConnect.

## License

MIT
