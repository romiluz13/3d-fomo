// Renders the frames in short pieces, then encodes box.mp4 and the still.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] });
const blender = (first, last, dir, size) => run('blender', ['-b', '--factory-startup', '--python-exit-code', '1', '--python', 'render.py', '--', first, last, dir, size].map(String));

rmSync('frames', { recursive: true, force: true });
mkdirSync('frames/still', { recursive: true });
for (let first = 0; first < 210; first += 30) blender(first, first + 29, 'frames', 1080);
blender(115, 115, 'frames/still', 1200);
run('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', 'frames/%04d.png', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'box.mp4']);
run('cwebp', ['-quiet', '-q', '82', 'frames/still/0115.png', '-o', 'still.webp']);
run('ffmpeg', ['-v', 'error', '-y', '-i', 'box.mp4', '-frames:v', '1', 'frames/closed.png']);
run('cwebp', ['-quiet', '-q', '84', '-resize', '900', '900', 'frames/closed.png', '-o', 'closed.webp']);
