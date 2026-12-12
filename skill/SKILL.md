---
name: tinyblockworld-daily
description: Make and schedule the daily TinyBlockWorld YouTube uploads - 2 long obby videos (~8 min, free AI voice and music) and 5 Shorts, rendered for free with the bundled blocky obby engine, hosted on the obby-media GitHub repo and scheduled on YouTube through Metricool. Use for the daily scheduled run, or when the owner asks for new TinyBlockWorld videos.
---

# TinyBlockWorld daily videos

Channel: **TinyBlockWorld** (YouTube @TinyBlockWorld-j6s, id UCZ_LgCoaqHEP5BFI_0ayR1A). Original blocky obby game
clips: an orange-hoodie runner with a teal cap jumps through obstacle courses over lava, icy water, neon grids, candy
goo or space. Audience: kids. Every video is **made for kids**.

The runner is a recurring character called **Tiny** (orange hoodie, teal cap). Kids come back for a character they
recognise, and on made-for-kids channels Shorts cannot link to the long videos, so Tiny's name and face carry the
channel: use "Tiny" in most titles ("Can Tiny Escape...?", "Tiny vs the Glass Bridge"), narrate as Tiny in the first
person ("I'm Tiny, and..." once per long video), and every long-video thumbnail shows Tiny's face (the default).

Every day: **2 long videos** (16:9, 7:30-9:00, free AI voice commentary + music + sound effects, custom thumbnail)
and **5 Shorts** (9:16, 13-30 s, captions + music + sound effects, no voice). Publish times (Europe/Amsterdam):
Shorts 08:30, 11:30, 14:30, 17:30, 20:30; long videos 16:00 and 19:00 - all on the day after the run.

Rules:
- Everything is made for free in this workspace. Never use vidIQ, Higgsfield, ElevenLabs, Artlist or any paid
  generation tool for this channel.
- Never name, tag or imitate Roblox or any real game, its logo, characters or maps ("obby", "parkour", "difficulty
  chart", "glass bridge" are generic and fine). No real people, brands or songs.
- Made-for-kids content: friendly words (no "die/kill/blood"; say "fail", "splash", "back to the checkpoint"), no
  scary jump scares, no asking viewers to comment (comments are off on kids' videos), no external links.
- The owner is usually asleep. Do not ask questions; decide, and say what you decided in the final message.
- Keep a task list.

## 0. Is there anything to do?

Publish day = tomorrow (Europe/Amsterdam). `getScheduledPosts` in Metricool (blogId 8640985) for that day: if YouTube
posts for TinyBlockWorld are already scheduled, do not make another set; tell the owner in one line and stop.

## 1. Set up (about 4 minutes)

```bash
mkdir -p /home/claude/obby /home/claude/tts
cp -r <this skill>/pipeline/* /home/claude/obby/
cd /home/claude/obby/web && npm i >/dev/null 2>&1
pip install --break-system-packages -q kokoro-onnx soundfile soxr
cd /home/claude/tts
curl -sL -o kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -sL -o voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
curl -sL https://raw.githubusercontent.com/ShubhanshuJaiswal/obby-media/main/history.json -o /home/claude/obby/history.json || echo '{"days":[]}' > /home/claude/obby/history.json
```
Chrome is at /usr/bin/google-chrome. If a download fails, retry once; if it still fails, stop and tell the owner (step 7).

## 2. Write today's plan: /home/claude/obby/plan.json

Read history.json first: never reuse a title, a hook or a long-video concept from the last 14 days, and do not use the
same theme for both long videos. `<this skill>/examples/day1.json` is a complete finished plan: copy its structure, never its text.

```json
{"date": "YYYY-MM-DD (publish day)", "seed": YYYYMMDD,
 "shorts": [{"id": "S1", "title": "...  #Shorts", "theme": "neon", "hud": {"label": "STAGE 21", "sub": "/30"},
             "obstacles": [...], "captions": [...], "description": "...", "tags": [...], "publishAt": "YYYY-MM-DDT08:30:00"}],
 "long":   [{"id": "L1", "title": "...", "theme": "lava", "hook": ["line", "line"],
             "stages": [{"theme": "candy", "level": 1, "fill": 7, "obstacles": [...], "narration": [...], "captions": [...], "chapter": "Stage 1 (Easy)"}],
             "thumb": {"stage": 12, "text": "IMPOSSIBLE\nSTAGE?!", "accent": "#ff4f4f"},
             "description": "... {CHAPTERS} ...", "tags": [...], "publishAt": "YYYY-MM-DDT16:00:00"}]}
```

**Engine reference**
- Themes: `lava`, `ice`, `neon`, `candy`, `space`, `xmas` (use xmas only from 1 to 26 December).
- Obstacles (`type`): `gap` (`wide`), `beam`, `spinner`, `ferry` (moving platform), `vanish` (disappearing tiles,
  `count`), `pad` (jump pad), `glass` (glass bridge, `rows`), `stairs` (`count`), `checkpoint`.
  Options on any obstacle: `fail: true` (fails once, then succeeds), `fail: 2` (two fails), `fail: "final"` (last
  obstacle only: ends the video on a fail, no finish), `nearMiss: true` (wobble on the edge; gap, beam, stairs).
- Times for captions and narration (`at`, `until`): seconds, or `o3` (start of obstacle 3, counting from 0), `o3end`,
  `fail0` / `fail1` (the splash of the 1st / 2nd fail), `choice2` (the moment before picking a glass panel on
  obstacle 2), `finish` (crossing the finish arch); add an offset like `fail0-0.4` or `o2+1.5`.
- Captions: `{"at": ..., "text": "TWO\nLINES MAX", "style": "gold|red|green|cyan|normal", "dur": 1.5}` or `"until"`.
  Max ~14 characters per line, 2 lines. Shorts: the first caption is the hook and sits from 0 until the first obstacle.
- Long-video stages: `level` 1-5 and `fill` N append N extra random obstacles of that difficulty after the scripted
  ones (a checkpoint lands in the middle). Narration: list of plain lines (spoken one after another from 0.5 s) or
  `{"at": "fail0-0.4", "text": "..."}` to land on a moment. Lines never overlap; a stage is stretched to fit its voice.

**What makes a good day** (from research on kids' gaming channels, Dec 2026)
- Long videos are the backbone of a new kids' channel; Shorts are the shop window. Put the most effort in the 2 long
  videos.
- YouTube does not monetise template-made, near-identical Shorts. Every Short must differ in format, world, hook and
  outcome from the other four of the day and from yesterday's five.
- Each Short must make sense on its own to a first-time viewer, show one idea, and put the question or the funny
  moment in the first second. Calm pace: the camera already follows Tiny smoothly; do not add rapid-fire captions
  (at most one caption every ~1.5 s).
- Holiday videos work best 2-3 weeks before the day: Christmas worlds from 1 to 24 December, New Year on 25-31 Dec.
- Series titles help kids find the next one ("Tiny's Obby Difficulty Chart #3", "Stage 21/30").

- Long video concepts (rotate; one per video): difficulty chart Easy->Impossible (theme per tier: candy, ice, lava,
  neon, space), one-theme escape story ("Can I escape the ... obby?"), "World tour" (a new theme every 2 stages),
  "100% no-fail run vs. rage run", "Speedrun challenge" (captions with time goals), "Only glass bridges", "Every
  stage gets harder", seasonal (Christmas, New Year, winter).
- 12-16 stages per long video, `fill` 6-9, 3-5 narration lines per stage. 3-5 stages with fails, spread out, the
  hardest near the end, and a near-miss or two. Stage 1 starts within 2 seconds of the teaser.
- Hook (narrated over a ~8 s teaser of the best fails): 2 short lines, a promise + a tease ("Stage thirteen almost
  broke me."). Final stage narration ends with a clear payoff and "See you tomorrow!".
- Narration voice: Tiny, an excited kid-friendly gamer. Short sentences (4-10 words), present tense, react to what
  happens ("Whoa!", "Nooo!", "Yes!"), count stages, never explain the engine.
- Shorts formats (use 5 different ones a day): glass-bridge choice ("Only 1% pick the right glass"), so-close fail
  ending (`fail: "final"`), rage stage (`fail: 2` then win), clutch near-miss, biggest jump (pads), "wait for the
  platform" (ferry), "don't stop on the tiles" (vanish), speed stage, last stage of 30. 2-4 obstacles, 13-30 s.
  The hook caption must create a question in the first second; the last caption pays it off.
- Titles: long <= 60 characters, curiosity + clear content ("Obby Difficulty Chart: EASY to IMPOSSIBLE"); Shorts
  <= 50 characters + " #Shorts". Thumbnail text: 1-2 words per line, 2 lines, uppercase, never the same as the title.
- Descriptions: 2-3 sentences, `{CHAPTERS}` in long ones, "New obby videos every day on TinyBlockWorld!", 3
  hashtags. Tags: 6-10, include "obby".

Check the length before building, and adjust `fill` or stages until both long videos are 7:30-9:00:
```bash
cd /home/claude/obby && python3 -I build_day.py plan.json --estimate 2>&1 | grep -E "TOTAL|^[LS]"
```

## 3. Build (about 75-90 minutes)

Run it in the background and poll every few minutes (`tail -3 build.log`). It is cached: rerunning resumes.
```bash
cd /home/claude/obby && python3 -I build_day.py plan.json > build.log 2>&1
```
Output: /home/claude/obbyday/final/{S1..S5,L1,L2}.mp4, L1_thumb.jpg, L2_thumb.jpg, manifest.json (titles,
descriptions with chapters filled in, durations).

## 4. Check before uploading

- Durations: long 7:30-9:00, Shorts 13-30 s; each file under 95 MB (`ls -la`).
- Look at a contact sheet of every video (ffmpeg frames at ~8 points, stitched with PIL) and both thumbnails: the
  runner is visible, captions are readable and not cut off, nothing is black or frozen.
- Fix problems by editing plan.json and rerunning step 3 (only changed items rebuild).

## 5. Host on GitHub

Media goes through the owner's public repo ShubhanshuJaiswal/obby-media (this channel only; never push Inkonomics or
LinkedIn media there). Its main branch is replaced each day by one orphan commit with today's files and history.json.
1. `add_repo` owner ShubhanshuJaiswal, repo obby-media, access push.
2. Update history: append `{"date", "titles": [all 7], "concepts": [long concepts], "themes": [...]}` to
   /home/claude/obby/history.json (keep the last 30 days).
3. Push:
```bash
rm -rf /tmp/om && mkdir /tmp/om && cd /tmp/om && git init -q -b main
cp /home/claude/obbyday/final/*.mp4 /home/claude/obbyday/final/*_thumb.jpg /home/claude/obby/history.json .
cp -r <this skill> skill    # a copy of this skill, so a run without the saved skill can still find it
echo "# TinyBlockWorld media (today only; replaced daily)" > README.md && git add -A
git -c user.name=Claude -c user.email=noreply@anthropic.com commit -qm "TinyBlockWorld <date>"
git push -f https://github.com/ShubhanshuJaiswal/obby-media HEAD:main
```
4. Check one URL answers 200: `curl -sI https://raw.githubusercontent.com/ShubhanshuJaiswal/obby-media/main/S1.mp4 | head -1`.
If add_repo or the push is refused, go to step 7b.

## 6. Schedule on YouTube with Metricool

`getBrandSettings`: the brand (blogId 8640985) must show youtubeData UCZ_LgCoaqHEP5BFI_0ayR1A. If not, step 7b and tell
the owner to reconnect the channel in Metricool. For each of the 7 videos, `createScheduledPost` with blogId 8640985,
date = publishAt with +01:00 (winter) or +02:00 (summer), and info (a JSON string) like:
```json
{"text": "<description>", "providers": [{"network": "youtube"}], "autoPublish": true, "draft": false,
 "media": ["https://raw.githubusercontent.com/ShubhanshuJaiswal/obby-media/main/L1.mp4"],
 "videoThumbnailUrl": "https://raw.githubusercontent.com/ShubhanshuJaiswal/obby-media/main/L1_thumb.jpg",
 "publicationDate": {"dateTime": "YYYY-MM-DDT16:00:00", "timezone": "Europe/Amsterdam"},
 "youtubeData": {"title": "<title>", "type": "video", "privacy": "public", "tags": [...], "category": "GAMING",
                 "madeForKids": true, "isAiGeneratedContent": false}}
```
Shorts: `"type": "short"` and no videoThumbnailUrl. If a long video is refused with VIDEO_THUMBNAIL_NOT_APPLICABLE,
retry once without videoThumbnailUrl and tell the owner the thumbnail needs a verified channel. Metricool's free plan
allows 10 YouTube posts per 24 hours; 7 fit. Never create a second post for a video already scheduled: check
`getScheduledPosts` for the day first when rerunning.

## 7. Tell the owner

`SendUserMessage`: the 7 titles with their publish times, the two long-video concepts, anything you decided or fixed,
and anything that failed. Send L1_thumb.jpg and L2_thumb.jpg and one Short with `SendUserFile` (proactive) so he can
spot-check. He can change or cancel any post in Metricool's planner before it goes out.

### 7b. Fallback: manual delivery
Send all 7 videos and 2 thumbnails with `SendUserFile` (proactive, attach), plus one message per video with title,
publish time, description and tags, and the upload settings: Audience "Yes, it's made for kids", category Gaming,
altered content "No", Shorts as Shorts. Say why automatic scheduling did not work and what fixes it.
