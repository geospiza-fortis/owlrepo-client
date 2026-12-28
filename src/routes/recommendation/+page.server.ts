import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Temporary, so that browsers do not remember it and the page could come back
export const load: PageServerLoad = () => {
  redirect(302, "/explore?show=worth-uploading");
};
