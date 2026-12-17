// Finds the links inside typed text. Pure: also run by `node --test lib/links.test.mjs`.
const names: [RegExp, string][] = [
  [/^docs\.google\.com\/document/, "Google Doc"], [/^docs\.google\.com\/spreadsheets/, "Google Sheet"], [/^(docs\.google\.com\/forms|forms\.gle)/, "Google Form"],
  [/^drive\.google\.com\/(drive\/)?(u\/\d+\/)?folders/, "Drive folder"], [/^drive\.google\.com/, "Drive file"],
  [/^((www|m)\.)?(youtube\.com|youtu\.be)\//, "YouTube"], [/^(www\.)?instagram\.com\//, "Instagram"],
];

// Also a link typed without https://: www.site.com, or a website followed by a path. The part after an @ is an email address.
const typed = /((?:https?:\/\/|(?<![@\w.\/-])(?:www\.|(?:[a-z\d-]+\.)+[a-z]{2,10}\/))[^\s<>"]+)/i;

/** The text cut into plain parts and links. A link is shown by a short name, or by its website. */
export function linkParts(text: string): { text: string; url?: string }[] {
  return text.split(typed).flatMap((part, i): { text: string; url?: string }[] => {
    if (i % 2 === 0) return part ? [{ text: part }] : [];
    // A full stop, comma or closing bracket after a link belongs to the sentence. A bracket opened inside the link stays.
    let end = part.length;
    while (/[.,;:!?'\]]/.test(part[end - 1]) || (part[end - 1] === ")" && !part.slice(0, end - 1).includes("("))) end--;
    const link = part.slice(0, end), url = /^https?:/i.test(link) ? link : `https://${link}`, rest = part.slice(end);
    if (!URL.canParse(url)) return [{ text: part }];
    const { host, pathname } = new URL(url);
    const name = names.find(([is]) => is.test(host + pathname))?.[1] ?? host.replace(/^www\./, "");
    return [{ text: name, url }, ...(rest ? [{ text: rest }] : [])];
  });
}
