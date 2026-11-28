# KytyPS5 Manager

Simple desktop launcher for [KytyPS5](https://github.com/KytyPS5/KytyPS5) on Windows.

Built this because launching games through CMD and swapping between different KytyPS5 builds/forks got annoying fast.

## What it does
- Keeps your PS5/PS4 games in one place with covers, status tags, and notes
- Lets you add multiple KytyPS5 builds or forks and set custom launch flags (defaults to `--game "{game}"`)
- Captures emulator console output and copies a ready-to-paste GitHub issue log in one click
- English, Turkish, and Russian UI
- Portable — saves everything in `data.json` next to the `.exe`

## How to use
1. Grab `KytyPS5-Manager-Windows.zip` from [Releases](../../releases) and extract it.
2. Run `KytyPS5-Manager.exe`.
3. Go to **Builds** -> add your `kyty_emulator.exe`.
4. Go to **Library** -> add your game folder/ELF and hit **Launch**.

> Note: Since this is an unsigned PyInstaller build, Windows SmartScreen/Defender might flag it. Full source code is right here in the repo, or you can build it yourself below.

## Build yourself
```bash
pip install -r requirements.txt pyinstaller
pyinstaller --noconfirm --onedir --windowed --add-data "ui;ui" --collect-all webview --collect-all pythonnet --collect-all clr_loader --name "KytyPS5-Manager" main.py
```

*Not affiliated with the KytyPS5 devs. No games or emulator binaries included.*
