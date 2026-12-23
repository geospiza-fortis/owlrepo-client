import { writable } from "svelte/store";

// LastUpload component
export const lastUpload = writable<{
  img: string | null;
  task_id: string | null;
}>({ img: null, task_id: null });
