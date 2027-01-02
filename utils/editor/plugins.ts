// Keep empty by default for CF-hosted v10 kernel. External v9 plugin hosts
// (e.g. office-plugins.ziziyi.com) cause unload Permissions-Policy noise and
// version skew. Reintroduce a same-origin plugin tree before enabling "featured".
export const pluginsBase: string = "";

export const allPlugins = [
  "ai",
  "apertium",
  "autocomplete",
  "bergamot",
  "chess",
  "cvbuilder",
  "datepicker",
  "deepl",
  "doc2md",
  "drawio",
  "easybib",
  "glavred",
  "grammalecte",
  "highlightcode",
  "html",
  "icons",
  "idphoto",
  "insertQR",
  "jitsi",
  "languagetool",
  "marketplace",
  "mathpix",
  "mendeley",
  "news",
  "ocr",
  "onlydraw",
  "photoeditor",
  "pixabay",
  "pomodoro",
  "rainbow",
  "speech",
  "speechrecognition",
  "telegram",
  "termef",
  "textcleaner",
  "texthighlighter",
  "thesaurus",
  "translator",
  "typograf",
  "videoembedder",
  "wordpress",
  "wordscounter",
  "youtube",
  "zhipu",
  "zoom",
  "zotero",
];

export const featuredPlugins = [
  "marketplace",
  "ai",
  "youtube",
  "jitsi",
  "photoeditor",
  "typograf",
  "languagetool",
  "thesaurus",
  "deepl",
  "zhipu",
];

export function getPluginConfigUrl(name: string) {
  if (!pluginsBase) return "";
  return `${pluginsBase.replace(/\/$/, "")}/${name}/config.json`;
}

export function getPluginsData(list: string[]) {
  if (!pluginsBase) {
    return { url: "", pluginsData: [], autostart: [] };
  }
  return {
    url: "",
    pluginsData: list.map(getPluginConfigUrl).filter(Boolean),
    autostart: [],
  };
}
