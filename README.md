# Mashup deck

A mashup studio that runs in your browser, styled like a 1970s tape deck. Take the part you love from one song, put it on another beat, slow it down, add reverb, master it and export it. Your audio files never leave your device.

![Mashup deck](docs/screenshot.png)

![Beat maker](docs/beat-maker.png)

## What it does

- **Pick a part:** drag over the waveform, with snapping to the beat.
- **Separate vocals and music:** an AI model runs on your own device. Listen to either one alone, use it in the mashup, or save it as an MP3.
- **Make a beat:** a step sequencer with drums, a sliding 808, chords and melody. Start from dreamy trap, rage, dark trap, slow R&B or lo-fi, get new ideas with one button, and match it to your song's tempo and key.
- **Match tempo and key:** finds the BPM and key of both tracks and fits the part to the beat.
- **Arrange:** place and repeat the part along the beat.
- **Slowed + reverb:** presets, or set speed, pitch, reverb and room size yourself.
- **Mix and master:** volume, bass, echo, ducking, warmth, brightness, glue compression and a loudness target.
- **Export:** 320 kbps MP3 or 16-bit WAV.

## Put it online with GitHub Pages

1. Create a new repository on GitHub.
2. Choose **Add file > Upload files** and drag in everything **inside** this folder, keeping the folders as they are. Every file is under GitHub's 25 MB browser upload limit.
3. Commit the files.
4. Open **Settings > Pages**, choose **Deploy from a branch**, pick your main branch and `/ (root)`, then save.

GitHub shows the site's address on that page once it is ready.

## Run it on your computer

Opening `index.html` by double-clicking blocks the vocal separator, because browsers don't let local pages read other local files. Start a small server in this folder instead:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | All styling. The colours are at the top. |
| `js/app.js` | Interface, mixing, playback and export |
| `js/beat.js` | Beat maker: sounds, patterns and idea generator |
| `js/dsp.js` | Time stretching, tempo and key detection, loudness, limiter |
| `js/separator.js` | Runs the vocal separation model |
| `models/` | The vocal model, split into two files |
| `vendor/` | ONNX Runtime Web and lamejs |
| `fonts/` | Shrikhand and Lexend |

## Shortcuts

Space plays and pauses. Ctrl/Cmd + Z undoes, and adding Shift redoes. With an arrangement block focused, the arrow keys move it and Delete removes it. Double-click a slider to reset it.

## Good to know

- Separating a whole song can take several minutes. The selected part is done first.
- It needs audio files such as MP3 or WAV. Links from streaming services don't work.

## Credits

- Vocal model: `UVR_MDXNET_1_9703` from [Ultimate Vocal Remover](https://github.com/Anjok07/ultimatevocalremovergui), by its developers and contributors, based on [KUIELab MDX-Net](https://github.com/kuielab/mdx-net). UVR asks that you credit it and check each model's own licence. This project is not affiliated with UVR.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.17.3, MIT
- [lamejs](https://github.com/zhuker/lamejs) 1.2.1, LGPL-3.0
- Fonts: [Shrikhand](https://fonts.google.com/specimen/Shrikhand) and [Lexend](https://fonts.google.com/specimen/Lexend), SIL Open Font License
