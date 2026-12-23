declare module "*.svx" {
  const component: import("svelte").Component;
  export default component;
}

declare module "tabulator-tables";

declare module "convolve" {
  /** Make a filter from a matrix. */
  export default function convolve(matrix: number[][]): {
    /** Apply it to a canvas, in place. */
    canvas(canvas: HTMLCanvasElement): void;
  };
}
