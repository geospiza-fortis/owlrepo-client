// Each signal moves the clock of the server by a minute, for limits
let skipped = 0;
const { now } = Date;
Date.now = () => now() + skipped;
process.on("SIGUSR2", () => (skipped += 60_001));
