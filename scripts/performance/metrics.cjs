const { appendFileSync } = require('node:fs');
const { monitorEventLoopDelay, performance } = require('node:perf_hooks');
const process = require('node:process');
const { setInterval } = require('node:timers');

const delay = monitorEventLoopDelay({ resolution: 10 });
delay.enable();

let wall = performance.now();
let cpu = process.cpuUsage();
let loop = performance.eventLoopUtilization();
setInterval(() => {
  const nextWall = performance.now();
  const nextCpu = process.cpuUsage();
  const nextLoop = performance.eventLoopUtilization();
  const delta = process.cpuUsage(cpu);
  appendFileSync(
    '/tmp/hotel-perf.ndjson',
    JSON.stringify({
      start: Date.now() - (nextWall - wall),
      end: Date.now(),
      elapsedMs: nextWall - wall,
      cpuMs: (delta.user + delta.system) / 1000,
      rssMiB: process.memoryUsage.rss() / 1048576,
      loopP99Ms: delay.percentile(99) / 1e6,
      loopActive: performance.eventLoopUtilization(nextLoop, loop).utilization,
    }) + '\n',
  );
  delay.reset();
  wall = nextWall;
  cpu = nextCpu;
  loop = nextLoop;
}, 500).unref();
