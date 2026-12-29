# Film renderer

No on-screen text. From this folder: `npm i three@0.170.0`, `pip install playwright numpy`, `playwright install chromium`, set `SONG` to your mp3, then `python render.py all` (repeat until it prints frame 1625; it stops every few minutes and resumes). Join the frames:

`ffmpeg -framerate 24 -i f/%05d.jpg -i your.mp3 -c:v libx264 -pix_fmt yuv420p -c:a aac film.mp4`
