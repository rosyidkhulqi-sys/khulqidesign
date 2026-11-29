// Where a mockup's kit lives (scripts/mockup-kit); which mockups have one is
// marked on the asset itself (assets.has_kit). A kit lives at
// public-files/mockups/<code>/kit/; for a Premium mockup its base.jpg there
// carries the watermark, and the clean one sits at the same key in
// private-files, fetched only for a Premium download.
import { PUBLIC_URL } from "../lib/r2";

// the kit folder's public address, ending in "/"
export const mockupKitUrl = (code) => `${PUBLIC_URL}/mockups/${code}/kit/`;

// the clean base's key in private-files (Premium downloads only)
export const mockupCleanBaseKey = (code) => `mockups/${code}/kit/base.jpg`;
