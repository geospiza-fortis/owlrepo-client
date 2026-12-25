import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// Explore starts with the charts of this page. This is temporary, so that
// browsers do not remember it and the page could come back.
export const load: PageServerLoad = () => {
  redirect(302, "/explore");
};
