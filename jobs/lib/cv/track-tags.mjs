// The track tags a cv.md bullet may open with ("[data] Built …"): the resume builder strips them, onboarding
// checks them. A track added to cv.md is added here in the same change, or it ships "[track]" to a recruiter.
export const TRACK_TAGS = ['core', 'data', 'web', 'ops', 'people', 'frontend', 'swe', 'ref'];

export const TRACK_TAG_RE = new RegExp(`^\\s*\\[(?:${TRACK_TAGS.join('|')})\\]\\s+`);
