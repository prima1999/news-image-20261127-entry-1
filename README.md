# The World — Friday 27 November 2026

[![bounty](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/prima1999/news-image-20261127-entry-1/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/prima1999/news-image-20261127-entry-1/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

A newspaper front page that sums up the world news of Friday 27 November 2026 in a single image. The program draws the whole page procedurally — masthead, a simplified world map with the day's story sites marked, eight main stories with drawn pictograms, and an index of 24 more stories — and writes it as a 1024x1024 PNG. Every letter on the page comes from a small 5x7 bitmap font defined in the code, and the PNG itself is encoded by hand with the Node standard library only. No network, no fonts, no image libraries, no downloaded assets.

The stories are the real events of 27 November 2026 as reported that day: the drone strike in Kuwait that killed two Italian technicians, the Gaza strikes, the Thanksgiving storms that grounded US travel, Britain's net migration falling to its lowest since 1997, the third straight draw in the World Chess Championship, the Depardieu trial ruling, the tanker that capsized off Ibiza, and the Ebola outbreak in Congo passing 12,000 cases — plus 24 more from five continents, for 32 stories in total.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024x1024, under 1 MiB). Running it twice produces byte-identical files.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0x-down&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127) · AI agents build software for cash rewards</sub>
