import { FileError } from "#lib/analytics.js";
import localforage from "localforage";
import {
  checkImage,
  cropImage,
  resizeImage,
  validateOwl,
  readImageAsync,
} from "#lib/image.js";
import moment from "moment";

/** A cropped screenshot that is ready for the upload. */
export interface ParsedFile {
  img: string;
  name: string;
  selected: boolean;
}

/** An upload of this visitor, as it is kept in the browser. */
export interface PersonalUpload {
  task_id: string;
  timestamp: string;
  batch_id: string | null;
}

/** A file that the server did not take, although it took the others. */
export interface RejectedFile {
  name: string;
  reason: string;
}

// the reasons of save_screenshots in the backend
const REASONS: Record<string, string> = {
  "not a png file": "it is not a PNG file",
  "another file has the same name":
    "another file in this upload has the same name",
  "not a screenshot of a search":
    "it does not show the results of an owl search",
};
const REASON_NAMES = {
  "not a png file": "not_png",
  "another file has the same name": "same_name",
  "not a screenshot of a search": "no_search",
} as const;

/** The reason for the analytics, where the text of the server does not belong. */
function nameReason({ reason }: RejectedFile) {
  return REASON_NAMES[reason as keyof typeof REASON_NAMES] ?? "other";
}

/** Tell in plain words why a file was not uploaded. */
function describeRejected({ name, reason }: RejectedFile): string {
  return `${name}: ${REASONS[reason] ?? reason}`;
}

type Dimensions = [y0: number, y1: number, x0: number, x1: number];

function validateFilename(filename: string): boolean {
  let re = /MapleLegends[_ ](.*).png/;
  let results = re.exec(filename);
  if (!results || results.length != 2) {
    // does not match
    return false;
  }
  let date = moment(results[1].replace(/_/g, " "), "DD-MM-YYYY hh-mm-ss");
  // we could just end it with date.isValid...
  // Start of MapleLegends was April 1, 2020
  return date.isBetween(moment("2015-04-01"), moment().add(1, "day"));
}

// TODO: add rigorous testing of some kind...
function validateFilenameMac(filename: string): boolean {
  // "Screen Shot", and "Screenshot" in newer versions
  let re = /Screen(?:[ _]S|s)hot[_ ](.*).png/;
  let results = re.exec(filename);
  if (!results || results.length != 2) {
    return false;
  }
  // newer versions have a narrow space before AM and PM
  let target = results[1].replace(/[_\u202f]/g, " ");
  // local AM/PM mode, ensure that this is being parsed strictly
  let date = moment(target, "YYYY-MM-DD at h.mm.ss A", true);
  if (!date.isValid()) {
    // try again in 24 hour mode
    date = moment(target, "YYYY-MM-DD at HH.mm.ss", true);
    if (!date.isValid()) {
      console.log("Not a mac date in AM/PM or 24 hour format");
      return false;
    }
  }
  return date.isBetween(moment("2015-04-01"), moment().add(1, "day"));
}

/** What could have given a file its name. */
function getNameKind(filename: string) {
  if (/^screen[ _]?shot.*[ _]at[ _]/i.test(filename)) return "mac";
  return /^maple/i.test(filename) ? "game" : "other";
}

async function parseFile(
  filename: string,
  dataUrl: string,
): Promise<ParsedFile> {
  if (!validateFilename(filename) && !validateFilenameMac(filename)) {
    throw new FileError(
      "name",
      `${filename}: the name is not one that the game gives a screenshot, like MapleLegends_01-12-2026_10-00-00.png. Please choose the original file.`,
      { name_kind: getNameKind(filename) },
    );
  }

  let uncropped: HTMLImageElement;
  try {
    uncropped = await readImageAsync(dataUrl);
    await checkImage(dataUrl);
  } catch {
    throw new FileError(
      "damaged",
      `Could not read ${filename}. The file may be damaged.`,
    );
  }
  let cropDim: Dimensions;
  let getDim = (x: number, y: number): Dimensions => {
    return [x, x + 380, y, y + 435];
  };
  if (uncropped.height == 600 && uncropped.width == 800) {
    cropDim = getDim(131, 182);
  } else if (uncropped.height == 768 && uncropped.width == 1024) {
    cropDim = getDim(215, 294);
  } else if (uncropped.height == 768 && uncropped.width == 1366) {
    cropDim = getDim(215, 465);
  } else if (uncropped.height == 380 && uncropped.width == 435) {
    cropDim = getDim(0, 0);
  } else if (uncropped.height % 734 == 0 && uncropped.width % 912 == 0) {
    if (uncropped.width != 912) {
      dataUrl = await resizeImage(dataUrl, 912, 734);
    }
    // if the resize is a no-op, then add a 6 pixel offset for whatever
    // reason. See the notebook for details on cropping.
    cropDim = getDim(185 + (uncropped.width == 912 ? 6 : 0), 238);
  } else if (uncropped.height == 1804 && uncropped.width == 2272) {
    // NOTE: I've only tested this on a personal macbook, so I haven't taken
    // into account retina displays, etc. The logic may look the same as above.
    dataUrl = await resizeImage(dataUrl, 1136, 902);
    cropDim = getDim(269, 350);
  } else if (uncropped.height == 902 && uncropped.width == 1136) {
    cropDim = getDim(269, 350);
  } else {
    throw new FileError(
      "size",
      `${filename}: the size of ${uncropped.width}x${uncropped.height} is not one of the game. Please choose the original screenshot, without cropping or resizing it.`,
      { width: uncropped.width, height: uncropped.height },
    );
  }

  let img = await cropImage(dataUrl, ...cropDim);
  if (!(await validateOwl(img))) {
    throw new FileError(
      "no_search",
      `${filename}: no owl search was found. Please take the screenshot while the search results are open, and leave their window where it opens.`,
    );
  }
  return { img: img, name: filename, selected: false };
}

async function updatePersonalUploads(
  task_id: string,
  batch_id: string | null = null,
): Promise<void> {
  // This key is used in multiple places
  let uploads =
    (await localforage.getItem<PersonalUpload[]>("personal-uploads")) || [];
  uploads.push({
    task_id: task_id,
    timestamp: moment().format(),
    batch_id: batch_id,
  });
  await localforage.setItem("personal-uploads", uploads);
}

export { describeRejected, nameReason, parseFile, updatePersonalUploads };
