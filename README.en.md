<p align="center">
  <img src="docs/assets/mystery-cover-art.png" alt="Mystery — a nebula, delicate orbits and a little light" width="100%">
</p>

<h1 align="center">Mystery</h1>
<p align="center">A little space for wonder.</p>
<p align="center">Natal charts · Cards · A birthday atlas · Music and focus</p>
<p align="center"><a href="README.md">中文</a> · <a href="https://github.com/SamanthaMengjunyu">Made by SaSa</a></p>

---

The independent Android version is **1.0.0**. Its release attachments remain in the handoff; see [Android release details](docs/ANDROID_RELEASE.md).

Mystery is my personal desktop project: a small, explorable universe for charts, cards, people and quiet moments. Open a natal chart, shuffle and cut a deck, turn a page in the Book of Answers, or leave a friend's birthday on an offline globe.

Calculations run locally. AI interpretation is optional. The current feature version is **12.0**, and the application interface is in Chinese. See the [immersive desktop update](docs/IMMERSIVE_DESKTOP_2026-11-09.md) and [desktop and mobile UI/UX review](docs/UI_UX_AUDIT_2026-10-26.md).

## Why make it?

I'll admit it: I have a bit of a mystical streak. Astrology and divination are hobbies of mine.

Quite a few apps charge for charts and interpretations, so I decided to make an all-in-one little toy of my own, something my friends and I could enjoy together.

It makes charts locally, keeps track of friends' birthdays, lets us draw cards or open the Book of Answers, and doubles as a music player when it's time to focus.

That's how Mystery came about: a hobby and a few everyday needs, gathered into the same little nebula.

## A look inside

### Explore the nebula

Rotate the scene and unfold its orbits to find a feature, or use the navigation above. Motion and quality settings are available.

![The nebula home with subtle translucent silver navigation](docs/assets/mystery-home-silver.jpg)

### Read a chart at your own pace

Four Pillars, Western astrology, Zi Wei Dou Shu and Jyotish each have their own visual structure. Select a planet, palace or pillar to explore its details. Calculation rules and raw results remain available alongside the presentation.

![A Western natal chart with planetary aspects and the Sun, Moon and Ascendant](docs/assets/mystery-natal-silver.jpg)

### Start with the ritual

Shuffle, cut and draw Tarot or Lenormand cards. Toss coins through six steps for Liu Yao, unfold a Plum Blossom reading, or turn a page in the Book of Answers.

![The three-dimensional Tarot table and its candlelit ring of cards](docs/assets/mystery-tarot-silver.jpg)

### Keep people on the map

Save birthplaces and current cities on an offline globe, choose a color for each person and keep a few notes. Birthday reminders use the friend's local time zone while the application is open.

![The offline birthday atlas with silver-glass controls](docs/assets/mystery-atlas-silver.jpg)

Local music folders and direct audio links can accompany a rotating nebula or globe in focus mode. Saved readings and personal records stay on your device.

<sub>These are actual screenshots of the current source build. People, dates and questions are fictional demonstration data. The cover is an AI-generated brand illustration.</sub>

## Features

| Area | Included |
| --- | --- |
| Natal charts | Four Pillars, Western astrology, Zi Wei Dou Shu, Jyotish |
| Questions | Liu Yao, Plum Blossom, Tarot, Lenormand, Book of Answers |
| People and places | Multiple birthday profiles, offline city search, map notes, time-zone-aware reminders |
| Quiet moments | Local music, direct audio links, nebula and globe focus modes |
| Saved records | Local history, import/export, replay for supported readings |
| Further exploration | Optional AI interpretation and follow-ups, true solar time, independent Python APIs |

## Run it

**Windows:** use `Mystery-12.0-setup.exe`. The installer bundles Python, Node.js and offline assets. It requires Windows 10/11 x64, [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and a WebGL 2 capable graphics driver. See [the desktop guide](DESKTOP.md).

**macOS:** source adaptations and build scripts are provided. Native packages, interaction testing, signing and notarization still need to be completed on a Mac. See [the macOS handoff](docs/MACOS_BUILD.md).

### From source

Python 3.10+ and Node.js 18+ are required. Python 3.12 has been verified on Windows. Node runs the bundled local Zi Wei engine; npm installation is unnecessary at runtime.

```sh
python -m venv .venv
```

Windows PowerShell:

```powershell
.venv/Scripts/python -m pip install -r requirements-desktop.txt
.venv/Scripts/python run_desktop.py
```

macOS:

```sh
.venv/bin/python -m pip install -r requirements-macos.txt
.venv/bin/python run_desktop.py
```

For the algorithms alone, use `python -m pip install .` and consult [the API guide](docs/ALGORITHMS.md).

## Local data and optional AI

Charts, card draws, the offline map and the birthday book work locally without an account. Birthdays, history, preferences and music directories are stored on your device. API keys are not written to application preferences.

When you request AI interpretation, relevant questions, chart information and conversations are sent to your configured provider. Device location requires consent, and network audio connects to the supplied address. See [privacy details](docs/PRIVACY.md).

## For curious developers

Mystery uses Three.js, pywebview, Python and SQLite. The core calculation modules can be used independently of the desktop interface.

- [API and calculation rules](docs/ALGORITHMS.md)
- [Build and release guide](docs/RELEASING.md)
- [Validation scope](docs/VALIDATION_0.11.2.md): 134 Python offline tests and the per-throw / interactive shuffle validation scope
- [Contributing](CONTRIBUTING.md)
- [Third-party sources and notices](THIRD_PARTY_NOTICES.md)

Run Python checks with `python scripts/check_desktop.py`. Frontend checks are in `scripts/check_*.mjs`.

Original project code and documentation are licensed under [AGPL-3.0-only](LICENSE), copyright SaSa (SamanthaMengjunyu). Third-party components retain their own licenses; see [COPYRIGHT](COPYRIGHT) and [third-party notices](THIRD_PARTY_NOTICES.md). For publishing from the Mac handoff, see the [GitHub publishing guide](docs/GITHUB_PUBLISH.md).

## About the maker

Hi, I'm **SaSa**. I work on AI products and make small experiments out of curiosity. Mystery is one of them.

If it resonates with you, sharing it, leaving feedback or giving the project a Star helps other people find it. For issues, please use fictional inputs or a minimal example you can share publicly.

[GitHub](https://github.com/SamanthaMengjunyu) · [My interactive desk](https://samanthamengjunyu.github.io/Samantha-creative.github.io/)
