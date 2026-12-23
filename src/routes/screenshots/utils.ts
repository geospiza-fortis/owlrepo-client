function extractName(screenshot: { name: string }): string {
  const match = /MapleLegends[_ ](.*).png/.exec(screenshot.name);
  // the desktop app only lists files with such a name
  if (!match) throw new Error(`unexpected file name: ${screenshot.name}`);
  return match[0];
}

export { extractName };
