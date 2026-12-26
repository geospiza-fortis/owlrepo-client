// Large libraries that only some pages need, so load them on first use
const scripts = new Map<string, Promise<unknown>>();

function addScript(src: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error(`could not load ${src}`));
    };
    document.head.append(script);
  });
}

export function loadScript(src: string): Promise<unknown> {
  let loaded = scripts.get(src);
  if (!loaded) {
    loaded = addScript(src).catch(async () => {
      // the network can be back a moment later
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return addScript(src);
    });
    // after two failures, try again the next time
    loaded.catch(() => scripts.delete(src));
    scripts.set(src, loaded);
  }
  return loaded;
}

const HEATMAP = "https://cdn.jsdelivr.net/cal-heatmap/3.3.10/cal-heatmap";

export async function loadCalHeatMap() {
  if (!document.querySelector(`link[href="${HEATMAP}.css"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `${HEATMAP}.css`;
    document.head.append(link);
  }
  // this version of cal-heatmap needs D3 v3 to be loaded first
  await loadScript("https://d3js.org/d3.v3.min.js");
  await loadScript(`${HEATMAP}.min.js`);
  return window.CalHeatMap;
}
