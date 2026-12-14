// Site configuration.
// The original PDF and Word files are not published with this site. Each document's path is relative to
// the source folder (the one holding IBUs/, Multi Council WSOs/ and Single Council WSOs/), so pointing a
// base URL at a copy of that folder turns on the "Open file" buttons.
//
// docsBase: used when the site is hosted. A web address for the source folder, ending in "/",
//   e.g. a SharePoint document library folder, or "documents/" if the folder is copied next to index.html.
//   Leave null to hide file links on the hosted site.
//
// For local use, create assets/config.local.js (git-ignored) and set localDocsBase to a file:/// URL, e.g.
//   window.INFOBASE_CONFIG = Object.assign(window.INFOBASE_CONFIG || {},
//     { localDocsBase: "file:///C:/path/to/Water%20Services%20Providers/" });
// It is loaded only when index.html is opened from disk.
window.INFOBASE_CONFIG = {
  docsBase: null
};
